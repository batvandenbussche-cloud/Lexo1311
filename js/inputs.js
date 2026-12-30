// Entrées : piano numérique (Web MIDI) et micro.
import { Detector, BUFFER } from './dsp.js';
import { Ear, LONGEST } from './ear.js';
import { Listener } from './listen.js';

export const midiSupported = () => typeof navigator.requestMIDIAccess === 'function';

// l'iPad annonce toujours une « session réseau » : ce n'est pas un piano, même si on l'écoute quand même
const GHOST = /network|session|réseau|virtual|virtuel|through|midiweb/i;

export class MidiInput {
  constructor(onOn, onOff, onChange, onPedal) { Object.assign(this, { onOn, onOff, onChange, onPedal, names: [] }); }
  async start() {
    this.access ??= await navigator.requestMIDIAccess();
    const wire = () => {
      this.names = [];
      this.access.inputs.forEach((inp) => {
        if (inp.state === 'disconnected') return;
        if (!GHOST.test(inp.name || '')) this.names.push(inp.name || 'Piano MIDI');
        inp.onmidimessage = (e) => this.read(e.data);
        // certains navigateurs d'iPad n'ouvrent pas la prise tout seuls
        if (inp.connection === 'closed') { try { inp.open?.()?.catch?.(() => {}); } catch { /* déjà ouverte */ } }
      });
      this.onChange(this.names);
    };
    this.access.onstatechange = wire;
    wire();
    return this.names;
  }
  // un message peut en contenir plusieurs à la suite, et répéter la même commande sans la réécrire
  read(data) {
    let s = 0;
    for (let i = 0; i < data.length;) {
      if (data[i] >= 0xf8) { i++; continue; }
      if (data[i] >= 0x80) { s = data[i++]; if (s >= 0xf0) return; }
      const c = s >> 4;
      if (c < 8) return;
      if (c === 12 || c === 13) { i++; continue; }
      const n = data[i], v = data[i + 1]; i += 2;
      if (v === undefined) return;
      if (c === 9 && v > 0) this.onOn(n, v); else if (c === 8 || c === 9) this.onOff(n);
      else if (c === 11 && n === 64) this.onPedal?.(v >= 40); // pédale de droite
    }
  }
}

// le micro ne démarre pas : ce qui bloque, et quoi faire. name : le nom de l'erreur du navigateur
export function micTrouble(name, { apple = false, midiweb = false } = {}) {
  const site = apple ? 'Safari' : 'Chrome';
  if (name === 'NoMic') return { title: 'Pas de micro ici', text: midiweb ? 'MIDIWeb Browser ne me laisse pas t’écouter. Joue avec le câble, ou ouvre Lexo Piano dans Safari.' : `Cette application ne me laisse pas t’écouter. Ouvre Lexo Piano dans ${site}.` };
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return { title: 'Aucun micro trouvé', text: 'Cet appareil n’a pas de micro, ou il est débranché. Branche-le, puis réessaie.' };
  if (name === 'NotReadableError' || name === 'AbortError') return { title: 'Le micro est déjà pris', text: 'Une autre application s’en sert peut-être : un appel, un enregistrement, la dictée. Ferme-la, puis réessaie.' };
  if (name === 'NotAllowedError' || name === 'SecurityError') return { title: 'Le micro n’est pas autorisé', text: midiweb ? 'Autorise le micro pour MIDIWeb Browser dans les Réglages de l’appareil, puis réessaie. Tu peux aussi jouer avec le câble.'
    : apple ? 'Touche « Réessayer », puis « Autoriser ». Si rien ne s’affiche, ouvre les Réglages de l’appareil, cherche Safari, puis Micro, et choisis « Autoriser ».' : 'Touche « Réessayer », puis « Autoriser ». Si rien ne s’affiche, touche l’icône à gauche de l’adresse du site, et autorise le micro.' };
  return { title: 'Le micro n’a pas démarré', text: 'Réessaie. Si ça recommence, ferme Lexo Piano et ouvre-le à nouveau.' };
}

// le fichier de l'oreille : chargé une fois, gardé hors ligne avec le reste
let weights = null;
export const loadEar = () => (weights ??= fetch('assets/ear.bin').then((r) => { if (!r.ok) throw new Error('oreille'); return r.arrayBuffer(); }).catch((e) => { weights = null; throw e; }));
const soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('trop long')), ms))]);

// Fait travailler l'oreille dans un fil à part. Si l'appareil ne sait pas faire, elle travaille sur place.
class Hearing {
  constructor(rate, onFrame) { Object.assign(this, { rate, onFrame, pace: 0, count: 0, clear: false, busy: 0, wait: [], late: [] }); }
  async open() {
    const w = await soon(loadEar(), 5000);
    try { await soon(this.spawn(w), 4000); } catch { this.close(); this.ear = new Ear(this.rate, w); }
  }
  spawn(w) {
    return new Promise((ok, no) => {
      const k = this.worker = new Worker(new URL('./ear-worker.js', import.meta.url), { type: 'module' });
      k.onerror = (e) => { e.preventDefault?.(); no(new Error('fil')); };
      k.onmessage = ({ data }) => { if (data.ready) { this.ready = true; ok(); return; } this.busy--; this.tuned = data.tuned; for (const f of data.out) this.onFrame(f.on, f.up, f.t); this.time(data.out.length, data.ms); };
      k.postMessage({ weights: w, rate: this.rate }); // une copie : le fichier resservira
    });
  }
  // x : la suite du son, dont le dernier échantillon date de t
  hear(x, t) {
    // un appareil occupé ailleurs prend du retard : on met le son de côté, et au-delà d'une demi-seconde on repart de maintenant
    this.wait.push(x);
    let n = 0; for (const y of this.wait) n += y.length;
    if (this.busy > 3) {
      if (n < LONGEST + this.rate / 2) return;
      while (n - this.wait[0].length >= LONGEST) n -= this.wait.shift().length;
      if (!this.clear) this.late.push(t);
      this.clear = true;
      return;
    }
    let y = x;
    if (this.wait.length > 1) { y = new Float32Array(n); let o = 0; for (const z of this.wait) { y.set(z, o); o += z.length; } }
    this.wait = [];
    if (this.ready) { this.busy++; this.worker.postMessage({ x: y, t, clear: this.clear }, [y.buffer]); this.clear = false; return; }
    if (this.clear) { this.ear.reset(); this.clear = false; }
    const from = performance.now(); let k = 0;
    this.ear.hear(y, (e, after) => { k++; this.onFrame(e.on, e.up, t - after / this.rate); });
    this.tuned = this.ear.tuned; this.time(k, performance.now() - from);
  }
  // le temps de calcul d'une tranche de 20 ms, en moyenne
  time(n, ms) { if (!n) return; this.count += n; this.pace += (ms / n - this.pace) * Math.min(1, Math.max(0.004 * n, 1 / this.count)); }
  // un appareil vraiment trop lent : mieux vaut l'ancienne méthode, moins fine mais plus légère
  slow(t) { while (this.late.length && t - this.late[0] > 30) this.late.shift(); return this.late.length > 3 || (!this.ready && this.count > 250 && this.pace > 10); }
  close() { this.worker?.terminate(); this.worker = null; this.ready = false; }
}

const USUAL = 0.08;  // le temps habituel entre la frappe et la réponse, déjà compté par le moteur
const SPAN = 32768, TAIL = 48, STEP = 128; // le navigateur livre le son par paquets de 128
export class MicInput {
  // expected() donne les notes attendues ; onNote(midi, retard) une note validée ; onHeard(midi) une autre note entendue
  // done() donne les notes déjà reconnues de l'accord demandé ; onAgain() : l'accord vient d'être rejoué en entier
  constructor(piano, expected, onNote, onHeard) { Object.assign(this, { piano, expected, onNote, onHeard, level: 0, on: false, ls: new Listener(), shift: 0 }); }

  async start() {
    await this.piano.start();
    this.piano.session('play-and-record');
    try { await this.open(); } catch (e) { this.piano.session('playback'); throw e; }
    this.on = true; this.tries = 0; this.zeros = false; this.deafT = -1e9;
    this.timer = setInterval(() => this.tick(), 20);
  }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = this.piano.ctx, rate = ctx.sampleRate;
    if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser();
    this.an.fftSize = SPAN;
    this.src.connect(this.an);
    this.buf = new Float32Array(SPAN); this.tail = null; this.openAt = performance.now();
    // l'oreille veut environ 48 000 échantillons par seconde : une carte son très rapide en donne deux fois trop, un casque sans fil deux ou trois fois trop peu
    this.zoom = rate > 60000 ? 0.5 : rate < 30000 ? Math.round(48000 / rate) : 1;
    if (!this.hearing && !this.det) {
      const h = new Hearing(rate * this.zoom, (on, up, t) => this.frame(on, up, t));
      try { await h.open(); this.hearing = h; } catch { this.det = new Detector(rate); }
    }
    if (this.hearing) this.hearing.clear = true;
    this.ls.reset();
    this.okAt = this.heardAt = performance.now();
  }

  // l'iPad coupe parfois le micro sans prévenir (voix, appel, autre son) : piste arrêtée, horloge figée ou silence parfait
  alive() {
    const t = this.stream?.getAudioTracks()[0], now = this.piano.ctx.currentTime, moved = now !== this.clock;
    this.clock = now;
    if (this.buf.some((x) => x !== 0)) this.heardAt = performance.now();
    // certains micros rendent un vrai zéro quand la pièce est calme : on ne rouvre qu'une fois pour ça
    const mute = performance.now() - this.heardAt > 2500 && !this.zeros;
    if (mute) this.zeros = true;
    return !!t && t.readyState === 'live' && !t.muted && this.piano.ctx.state === 'running' && moved && !mute;
  }

  tick() {
    if (this.reviving) return;
    const at = this.piano.time;
    this.an.getFloatTimeDomainData(this.buf);
    const now = performance.now();
    const was = this.zeros, ok = this.alive();
    if (this.zeros && !was) { this.revive(); return; }
    if (ok) { this.okAt = now; if (this.tries) { this.tries = 0; this.onBack?.(); } }
    else if (now - this.okAt > 500) { this.revive(); return; }
    // quand l'application parle, le micro l'entend : ce n'est ni une note ni du bruit dans la pièce
    if (this.deaf?.()) this.deafT = now;
    if (this.det) { this.old(at, now); return; }
    let s = 0; for (let i = SPAN - 2048; i < SPAN; i++) s += this.buf[i] * this.buf[i];
    this.level = Math.sqrt(s / 2048); this.top = Math.max(this.level, (this.top || 0) * 0.9995);
    let x = this.fresh(at);
    if (x.length && this.zoom !== 1) x = this.scale(x);
    if (x.length) this.hearing.hear(x, at);
    if (this.hearing.slow(at)) { this.hearing.close(); this.hearing = null; this.det = new Detector(this.piano.ctx.sampleRate); }
  }

  // ramène le son à la vitesse que l'oreille connaît : une moyenne de deux échantillons, ou des points ajoutés entre deux
  scale(x) {
    const z = this.zoom, y = new Float32Array(Math.floor(x.length * z));
    if (z < 1) { for (let i = 0; i < y.length; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2; return y; }
    let a = this.edge || 0;
    for (let i = 0; i < x.length; i++) { for (let k = 1; k <= z; k++) y[i * z + k - 1] = a + (x[i] - a) * k / z; a = x[i]; }
    this.edge = a;
    return y;
  }

  // ce qui est arrivé depuis la dernière lecture : on retrouve la fin de l'ancienne dans la nouvelle, sans trou ni doublon
  fresh(at) {
    const b = this.buf, guess = Math.round((at - this.readAt) * this.piano.ctx.sampleRate / STEP);
    if (!this.tail) {
      // au tout début, on attend d'avoir assez de vrai son
      if (b[SPAN - LONGEST * 1.5] === 0 && performance.now() - this.openAt < 1500) return new Float32Array(0);
      this.tail = b.slice(SPAN - TAIL); this.readAt = at;
      return b.slice(SPAN - LONGEST);
    }
    const same = (n) => { for (let i = 0, o = SPAN - n - TAIL; i < TAIL; i++) if (b[o + i] !== this.tail[i]) return false; return true; };
    const most = Math.floor((SPAN - TAIL) / STEP);
    let n = -1;
    for (let d = 0; d <= most && n < 0; d++) for (const k of d ? [guess + d, guess - d] : [guess]) if (k >= 0 && k <= most && same(k * STEP)) { n = k * STEP; break; }
    if (n < 0) { n = LONGEST; if (this.hearing) this.hearing.clear = true; } // un trou : on repart de ce qu'on a
    if (n) { this.tail = b.slice(SPAN - TAIL); this.readAt = at; }
    return b.slice(SPAN - n);
  }

  // shift : l'accord du piano, en demi-tons. Sur un piano un demi-ton plus bas, la touche Do sonne comme un Si
  sounds(keys) { return this.shift ? keys.map((m) => m + this.shift).filter((m) => m > 20 && m < 109) : keys; }

  // la réponse de l'oreille pour une tranche de 20 ms, finie à l'instant t
  frame(on, up, t) {
    if (!this.on || this.reviving) return;
    const r = this.ls.frame(on, up, t, this.sounds(this.expected()), this.since?.() ?? -9, this.sounds(this.done?.() ?? []));
    if (performance.now() - this.deafT < 350) { this.ls.forget(); return; }
    for (const m of r.hits) this.onNote(m - this.shift, Math.max(0, this.piano.time - r.at - USUAL));
    if (r.again) this.onAgain?.();
    if (r.heard !== null) this.onHeard(r.heard - this.shift);
  }

  // l'ancienne méthode, pour les appareils trop lents
  old(at, now) {
    const fuss = this.det.fuss, r = this.det.process(this.buf.subarray(SPAN - BUFFER), at, this.sounds(this.expected()), this.since?.() ?? -9);
    this.level = r.level;
    if (now - this.deafT < 350) { this.det.fuss = fuss; this.det.wait = []; return; }
    for (const m of r.hits) this.onNote(m - this.shift, r.late);
    if (r.heard !== null) this.onHeard(r.heard - this.shift);
  }
  // pour l'avis envoyé : comment le micro travaille ici
  get how() { return !this.hearing && !this.det ? '' : `${this.det ? 'ancienne écoute' : `oreille ${this.hearing.pace.toFixed(1)} ms${this.hearing.ready ? '' : ' sur place'}${Math.abs(this.hearing.tuned || 0) > 0.1 ? `, piano ${this.hearing.tuned < 0 ? 'trop bas' : 'trop haut'} de ${Math.round(Math.abs(this.hearing.tuned) * 100)} %` : ''}`}${this.shift ? `, réglé ${this.shift > 0 ? '+' : ''}${this.shift} demi-ton` : ''}, niveau ${this.top ? Math.round(20 * Math.log10(this.top)) : '?'} dB`; }
  get noisy() { return ((this.det || this.ls).fuss || 0) > 1; }

  // rouvre le micro ; après deux essais sans résultat, on demande un toucher (l'iPad l'exige parfois)
  async revive(touched = false) {
    if (!this.on || (this.reviving && !touched)) return;
    const mine = this.reviving = {};
    this.tries++; this.level = 0;
    if (this.tries > 2) this.onLost?.();
    this.close();
    const limit = new Promise((r, no) => setTimeout(() => no(new Error('trop long')), 2500));
    try { this.piano.session('play-and-record'); this.piano.ctx.resume().catch(() => {}); await Promise.race([this.open(), limit]); } catch { /* nouvel essai plus bas */ }
    if (this.reviving !== mine) return;
    if (!this.on) { this.close(); this.reviving = null; return; }
    // laisse au micro le temps de repartir, de plus en plus longtemps
    this.okAt = performance.now() + Math.min(3000, 400 * this.tries);
    this.reviving = null;
    if (!this.an) this.an = this.piano.ctx.createAnalyser();
  }

  close() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; try { this.src?.disconnect(); } catch { /* déjà débranché */ } }

  stop() {
    clearInterval(this.timer);
    this.on = false; this.reviving = null;
    this.close();
    this.level = 0;
    this.piano.session('playback');
  }
}
