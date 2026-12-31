// L'écoute précise d'un enregistrement : un grand réseau qui retrouve les notes d'un piano seul.
// Le réseau : « High-resolution Piano Transcription », Qiuqiang Kong et ses collègues, CC BY 4.0, converti pour le navigateur (piano-to-score-onnx).
// Trop lent pour jouer en direct, il ne sert qu'à transformer un son en morceau.

export const RATE = 16000;
const N = 2048, HOP = 160, MELS = 229, KEYS = 88, FPS = RATE / HOP;
const SEG = 1000, EDGE = 60, STEP = SEG - 2 * EDGE; // des bouts de 10 s, dont les bords se recouvrent

// l'échelle « mel » de Slaney, triangles d'aire égale
function mels() {
  const hz = (m) => (m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27)), mel = (f) => (f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) * 27 / Math.log(6.4));
  const a = mel(30), b = mel(8000), p = Array.from({ length: MELS + 2 }, (_, i) => hz(a + (b - a) * i / (MELS + 1))), df = RATE / N;
  return Array.from({ length: MELS }, (_, i) => {
    const [l, c, r] = [p[i], p[i + 1], p[i + 2]], from = Math.ceil(l / df), w = [];
    for (let k = from; k * df < r; k++) w.push(Math.max(0, Math.min((k * df - l) / (c - l), (r - k * df) / (r - c))) * 2 / (r - l));
    return { from, w };
  });
}
// transformée de Fourier réelle, en rangeant les échantillons par paires
function spectrum() {
  const h = N / 2, bits = Math.log2(h), cos = new Float32Array(h), sin = new Float32Array(h), rev = new Uint16Array(h), re = new Float32Array(h), im = new Float32Array(h), win = new Float32Array(N), out = new Float32Array(h + 1);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  for (let i = 0; i < h; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  return (at) => {
    for (let i = 0; i < h; i++) { const r = rev[i]; re[r] = at(2 * i) * win[2 * i]; im[r] = at(2 * i + 1) * win[2 * i + 1]; }
    for (let size = 2; size <= h; size *= 2) for (let j = 0, half = size / 2, step = N / size, k = 0; j < half; j++, k += step) {
      const c = cos[k], s = sin[k];
      for (let a = j; a < h; a += size) { const b = a + half, x = re[b], y = im[b], tr = x * c + y * s, ti = y * c - x * s; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
    }
    out[0] = (re[0] + im[0]) ** 2; out[h] = (re[0] - im[0]) ** 2;
    for (let k = 1; k <= h / 2; k++) {
      const j = h - k, er = (re[k] + re[j]) / 2, ei = (im[k] - im[j]) / 2, or = (im[k] + im[j]) / 2, oi = (re[j] - re[k]) / 2, c = cos[k], s = sin[k], tr = or * c + oi * s, ti = oi * c - or * s;
      out[k] = (er + tr) ** 2 + (ei + ti) ** 2; out[j] = (er - tr) ** 2 + (ti - ei) ** 2;
    }
    return out;
  };
}
// une image du bout de son : 229 hauteurs, 100 fois par seconde
function picture(x, { bank, fft }) {
  const out = new Float32Array(SEG * MELS);
  for (let t = 0; t < SEG; t++) {
    const o = t * HOP, P = fft((i) => x[o + i]);
    for (let m = 0; m < MELS; m++) { const { from: f, w } = bank[m]; let s = 0; for (let k = 0; k < w.length; k++) s += w[k] * P[f + k]; out[t * MELS + m] = 10 * Math.log10(Math.max(s, 1e-10)); }
  }
  return out;
}

export const total = (x) => Math.floor(x.length / HOP) + 1;
export const pieces = (x) => Math.ceil(total(x) / STEP);
// le bout n° i, avec ce qui l'entoure ; aux deux extrémités, le son est replié sur lui-même
export function cut(x, i) {
  const from = (i * STEP - EDGE) * HOP - N / 2, out = new Float32Array((SEG - 1) * HOP + N), L = x.length;
  for (let j = 0; j < out.length; j++) { let k = from + j; if (k < 0) k = -k; else if (k >= L) k = 2 * L - 2 - k; out[j] = x[k] || 0; }
  return out;
}
// Le réseau n'entend pas les mêmes fausses notes à tous les volumes : on écoute deux fois et on fait la moyenne.
// Un son fort est réécouté 20 dB plus bas, un son faible 15 dB plus haut
export const lift = (top) => (top > 0.06 ? -20 : 15);
// ort : onnxruntime-web. cnn, rnn : les deux moitiés du réseau. Rend une fonction qui écoute un bout de son ; again : l'écart de la deuxième écoute, en dB
export async function listener(ort, cnn, rnn) {
  const kit = { bank: mels(), fft: spectrum() }, A = await ort.InferenceSession.create(cnn), B = await ort.InferenceSession.create(rnn);
  const once = async (mel) => {
    const r = await B.run(await A.run({ logmel: new ort.Tensor('float32', mel, [1, SEG, MELS]) })), keep = (t) => t.data.slice(EDGE * KEYS, (EDGE + STEP) * KEYS);
    return { onset: keep(r.onset), offset: keep(r.offset), frame: keep(r.frame), velocity: keep(r.velocity) };
  };
  return async (x, again = 0) => {
    const mel = picture(x, kit), r = await once(mel); if (!again) return r;
    const s = await once(mel.map((v) => Math.max(-100, v + again)));
    for (const k in r) for (let i = 0; i < r[k].length; i++) r[k][i] = (r[k][i] + s[k][i]) / 2;
    return r;
  };
}
// réunit les bouts, dans l'ordre
export function join(parts, T) {
  const all = {};
  for (const k of ['onset', 'offset', 'frame', 'velocity']) { all[k] = new Float32Array(T * KEYS); parts.forEach((p, i) => all[k].set(p[k].subarray(0, Math.min(STEP, T - i * STEP) * KEYS), i * STEP * KEYS)); }
  return all;
}

// des courbes vers les notes : une attaque est un sommet franc, et la note dure jusqu'à ce que le son s'éteigne ou soit étouffé
export function notes({ onset, offset, frame, velocity }, T, min = 0.2) {
  const out = [];
  for (let k = 0; k < KEYS; k++) {
    const at = (a, t) => a[t * KEYS + k];
    const peak = (a, t, lim) => {
      if (at(a, t) <= lim || t < 4 || t >= T - 4) return null;
      for (let i = 0; i < 4; i++) if (at(a, t - i) < at(a, t - i - 1) || at(a, t + i) < at(a, t + i + 1)) return null;
      const p = at(a, t - 1), c = at(a, t), n = at(a, t + 1), low = Math.min(p, n);
      return c > low ? (n - p) / (c - low) / 2 : 0;
    };
    let cur = null, off = null, low = null;
    const end = (t) => { if (cur) { cur.end = Math.max(cur.t + 0.04, t / FPS); out.push(cur); cur = null; } };
    for (let t = 0; t < T; t++) {
      const p = peak(onset, t, min);
      if (p !== null) { end(t - 1); cur = { midi: 21 + k, t: Math.max(0, (t + p) / FPS), end: 0, vel: Math.max(1, Math.min(127, Math.round(at(velocity, t) * 128))), sure: at(onset, t) }; off = low = null; continue; }
      if (!cur) continue;
      const q = peak(offset, t, 0.3);
      if (q !== null) off = t;
      if (low === null && at(frame, t) <= 0.1) low = t;
      if (low !== null) { end(off !== null && low - off < 100 ? off : low); continue; }
      if (t / FPS - cur.t > 20) end(t);
    }
    end(T - 1);
  }
  return out.sort((a, b) => a.t - b.t || a.midi - b.midi);
}
