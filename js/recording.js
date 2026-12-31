// Un son (fichier ou micro) devient un morceau. Ici, tout ce qui touche à l'appareil : décoder, télécharger, répartir le travail.
import { agree, alone, frames, notesOf, ready, toScore } from './transcribe.js';
import { cut, join, lift, notes, pieces, total, RATE } from './transcribe-fine.js';
import { loadEar } from './inputs.js';
import { spots, verdict } from './airs.js';

export const LIMIT = 6 * 60; // au-delà, un iPad manque de mémoire
export const isSound = (f, head = '') => /^(audio|video)\//.test(f.type) && !/midi/.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|mov|webm|caf|aiff?)$/i.test(f.name) || /^(ID3|OggS|fLaC)/.test(head);
const HEAR = 48000, STEP = HEAR / 50, LEAD = 150, KEYS = 88, LONG = 16384;
const Offline = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;

// trois fois moins d'échantillons, sans repliement : un filtre qui coupe juste sous 8 kHz
export function third(x) {
  const H = 48, w = Array.from({ length: 2 * H + 1 }, (_, i) => { const t = i - H, c = 0.3125; return (t ? Math.sin(Math.PI * c * t) / (Math.PI * t) : c) * (0.42 + 0.5 * Math.cos(Math.PI * t / H) + 0.08 * Math.cos(2 * Math.PI * t / H)); });
  const out = new Float32Array(Math.floor(x.length / (HEAR / RATE)));
  for (let i = 0; i < out.length; i++) { const c = 3 * i; let s = w[H] * x[c]; for (let k = 1; k <= H; k++) s += w[H + k] * ((x[c - k] || 0) + (x[c + k] || 0)); out[i] = s; }
  return out;
}
// rend le son en une seule voix, à deux vitesses : une par oreille
export async function decode(data) {
  const C = Offline(), ctx = new C(1, 1, HEAR);
  let buf;
  try { buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); p?.then?.(ok, no); }); } catch { throw new Error('je ne sais pas lire ce format de son. Essaie en MP3, M4A ou WAV.'); }
  if (buf.duration > LIMIT) throw new Error(`il dure ${Math.round(buf.duration / 60)} minutes. Garde un extrait de ${LIMIT / 60} minutes au plus.`);
  if (buf.duration < 1.5) throw new Error('il est trop court.');
  const x = new Float32Array(buf.length), C2 = buf.numberOfChannels;
  for (let c = 0; c < C2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / C2; }
  let top = 0; for (let i = 0; i < x.length; i += 7) top = Math.max(top, Math.abs(x[i]));
  if (top < 0.002) throw new Error('je n’entends rien dedans.');
  return { x, low: third(x) };
}

// les fichiers du grand réseau : 40 Mo, téléchargés une fois et gardés sur l'appareil
async function big(name, size, got) {
  const r = await fetch(`assets/ecoute/${name}`);
  if (!r.ok) throw new Error(name);
  if (!r.body?.getReader) { const b = await r.arrayBuffer(); got(b.byteLength); return b; }
  const out = new Uint8Array(size), rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > size) throw new Error(name); out.set(value, n); n += value.length; got(value.length); }
  if (n !== size) throw new Error(name);
  return out.buffer;
}
const CNN = 14958714, RNN = 25571569;

// progress(part, de 0 à 1). signal : pour arrêter. quick(morceau, piano seul ?) : la première écoute, avant la longue. fine : tenter l'écoute précise
// team : combien de grands réseaux à la fois, chacun prend un demi-gigaoctet
export async function toPiece({ x, low }, { progress = () => {}, signal, quick = () => {}, fine = true, team: most = 1 } = {}) {
  const workers = new Set(), cores = navigator.hardwareConcurrency || 4;
  const open = () => { const k = new Worker(new URL('./transcribe-worker.js', import.meta.url), { type: 'module' }); workers.add(k); return k; };
  const stop = () => { for (const k of workers) k.terminate(); workers.clear(); };
  const ask = (k, msg, move = [], tick) => new Promise((ok, no) => {
    if (signal?.aborted) { no(new DOMException('arrêté', 'AbortError')); return; }
    const halt = () => no(new DOMException('arrêté', 'AbortError')); signal?.addEventListener('abort', halt, { once: true });
    k.onerror = (e) => { e.preventDefault?.(); no(new Error('fil')); };
    k.onmessage = ({ data }) => { if (data.tick) { tick?.(data.tick); return; } signal?.removeEventListener('abort', halt); if (data.error) no(new Error(data.error)); else ok(data); };
    k.postMessage(msg, move);
  });
  try {
    const weights = await loadEar(); let y = ready(x, HEAR); x = null; const T = frames(y, HEAR), n = Math.max(1, Math.min(3, cores - 1, Math.ceil(T / 1500)));
    const hands = Array.from({ length: n }, open), head = y.slice(0, 25 * HEAR);
    // d'abord l'oreille du micro : rapide, elle suffit si la suite échoue
    const { tuned } = await ask(hands[0], { x: head, rate: HEAR, weights }, [head.buffer]);
    const on = new Float32Array(T * KEYS), up = new Float32Array(T * KEYS); let seen = 0; const all = T + (n - 1) * LEAD;
    await Promise.all(hands.map(async (k, i) => {
      const a = Math.floor(T * i / n), b = Math.floor(T * (i + 1) / n), s = Math.max(0, a - LEAD), part = y.slice(s * STEP, (b - 1) * STEP + LONG);
      const r = await ask(k, { x: part, rate: HEAR, weights, tuned, a: a - s, b: b - s }, [part.buffer], (d) => { seen += d; progress(0.2 * Math.min(1, seen / all)); });
      on.set(r.on, a * KEYS); up.set(r.up, a * KEYS);
    }));
    const first = toScore(notesOf(on, up, y, HEAR)); let found = null; y = null; // la mémoire est comptée sur une tablette
    if (first) await quick(first, alone(on, up));
    if (fine) try {
      let got = 0; const tell = (d) => { got += d; progress(0.2 + 0.1 * got / (CNN + RNN)); };
      const cnn = await big('cnn.onnx', CNN, tell), rnn = await big('rnn.onnx', RNN, tell);
      stop();
      let loud = 0; for (let i = 0; i < low.length; i++) loud = Math.max(loud, Math.abs(low[i])); const again = lift(loud);
      const P = pieces(low), parts = new Array(P), team = Array.from({ length: Math.min(P, most) }, open); let next = 0, done = 0;
      await Promise.all(team.map(async (k, i) => {
        if (i === team.length - 1) await ask(k, { cnn, rnn }, [cnn, rnn]); else await ask(k, { cnn: cnn.slice(0), rnn: rnn.slice(0) });
        while (next < P) { const i = next++, bit = cut(low, i); parts[i] = (await ask(k, { bit, again }, [bit.buffer])).r; progress(0.3 + 0.7 * ++done / P); }
      }));
      const L = total(low); found = toScore(agree(notes(join(parts, L), L), on, HEAR));
    } catch (e) { if (e.name === 'AbortError') throw e; } // pas de connexion, ou appareil trop juste : on garde la première écoute
    if (!found && !first) throw new Error('je n’y entends pas de piano.');
    return { raw: found || first, fine: !!found };
  } finally { stop(); }
}

// enregistre au micro. Rend { level(), stop() → données, cancel() }
export async function record(piano) {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('micro'), { name: 'NoMic' });
  await piano.start(); piano.session('play-and-record');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) { piano.session('playback'); throw e; }
  const src = piano.ctx.createMediaStreamSource(stream), an = piano.ctx.createAnalyser(), v = new Float32Array(an.fftSize = 2048), rec = new MediaRecorder(stream, { audioBitsPerSecond: 192000 }), bits = [];
  const wide = piano.ctx.createAnalyser(), w = new Float32Array(wide.fftSize = 8192); wide.smoothingTimeConstant = 0;
  src.connect(an); src.connect(wide); rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  rec.start(1000);
  const close = () => { src.disconnect(); for (const t of stream.getTracks()) t.stop(); piano.session('playback'); };
  return {
    rate: piano.ctx.sampleRate, size: w.length,
    hear() { wide.getFloatTimeDomainData(w); return w; }, // les huit mille derniers échantillons
    level() { an.getFloatTimeDomainData(v); let s = 0; for (const x of v) s += x * x; return Math.sqrt(s / v.length); },
    stop: () => new Promise((ok, no) => { rec.onstop = () => { close(); new Blob(bits, { type: rec.mimeType }).arrayBuffer().then(ok, no); }; if (rec.state === 'inactive') rec.onstop(); else rec.stop(); }),
    cancel() { rec.onstop = null; try { rec.stop(); } catch { /* déjà arrêté */ } close(); },
  };
}

// reconnaît un air parmi nos morceaux et ceux de la personne (mine : [[id, hauteurs]]), à part, sur l'appareil
export function knower() {
  const k = new Worker(new URL('./airs-worker.js', import.meta.url), { type: 'module' }); let last = Promise.resolve(), dead = false, wake = () => {};
  const ask = (msg, move = []) => (last = last.catch(() => {}).then(() => new Promise((ok, no) => {
    if (dead) { no(new Error('fermé')); return; }
    wake = () => no(new Error('fermé')); k.onerror = (e) => { e.preventDefault?.(); no(new Error('fil')); }; k.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data)); k.postMessage(msg, move);
  })));
  return {
    async load(mine = []) { const r = await fetch('assets/airs.bin'); if (!r.ok) throw new Error('airs'); const index = await r.arrayBuffer(); await ask({ index, mine }, [index]); },
    // bits : des passages déjà analysés ({ frames, binHz }) ou du son ({ x, rate })
    async judge(bits, progress = () => {}) { const heard = []; for (let i = 0; i < bits.length; i++) { const { list } = await ask(bits[i]); if (list.length) heard.push(list); progress((i + 1) / bits.length); } return verdict(heard, bits[0].x ? bits[0].x.length / bits[0].rate : bits[0].frames.length / 20); },
    close() { dead = true; k.terminate(); wake(); },
  };
}
export const passages = (x) => spots(x.length / HEAR).map(([a, b]) => ({ x: x.slice(Math.round(a * HEAR), Math.round(b * HEAR)), rate: HEAR }));
