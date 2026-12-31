// Reconnaît un air à l'oreille, quel que soit l'instrument : on compare la suite des hauteurs entendues (12 par octave,
// cinq fois par seconde) à celle de chaque morceau, dans les douze tons et en laissant le tempo respirer.
// Tout se passe sur l'appareil. L'index des morceaux (assets/airs.bin) est fabriqué par tools/build-airs.mjs.
import { makeFFT } from './dsp.js';

const LO = 33, BANDS = 64, FINE = 20, GROUP = 4, TOP = 2300, D = 12;
export const HZ = FINE / GROUP; // images comparées, par seconde
const TEMPI = [0.7, 1, 1.4], STRAY = 0.08; // ce que coûte un écart de tempo

export const binsFor = (binHz) => Math.ceil(TOP / binHz);
// les spectres d'un son déjà enregistré, vingt fois par seconde
export function spectra(x, rate) {
  const n = rate > 30000 ? 8192 : 4096, fft = makeFFT(n), out = [], full = new Float32Array(n / 2), keep = binsFor(rate / n);
  for (let at = 0; at + n <= x.length; at += rate / FINE) { fft(x.subarray(Math.round(at), Math.round(at) + n), full); out.push(full.slice(0, keep)); }
  return { frames: out, binHz: rate / n };
}
// l'accord de l'instrument, en fraction de demi-ton
function tuning(frames, binHz) {
  const s = new Float32Array(frames[0].length); for (const f of frames) for (let k = 0; k < s.length; k++) s[k] += f[k];
  let re = 0, im = 0;
  for (let k = Math.ceil(200 / binHz); k < s.length - 1; k++) if (s[k] > s[k - 1] && s[k] >= s[k + 1]) {
    const a = Math.log(s[k - 1] + 1e-9), b = Math.log(s[k] + 1e-9), c = Math.log(s[k + 1] + 1e-9), m = 12 * Math.log2((k + (a - c) / (2 * (a - 2 * b + c) - 1e-9)) * binHz / 440);
    re += s[k] * Math.cos(2 * Math.PI * m); im += s[k] * Math.sin(2 * Math.PI * m);
  }
  return Math.atan2(im, re) / (2 * Math.PI);
}
function unit(C, T) {
  for (let t = 0; t < T; t++) {
    let mean = 0, e = 0; for (let d = 0; d < D; d++) mean += C[t * D + d] / D;
    for (let d = 0; d < D; d++) { C[t * D + d] -= mean / 2; e += C[t * D + d] ** 2; }
    e = Math.max(Math.sqrt(e), 1e-6); for (let d = 0; d < D; d++) C[t * D + d] /= e;
  }
  return C;
}
// des spectres vers la suite des hauteurs
export function shape({ frames, binHz }) {
  const n = frames.length, T = Math.floor(n / GROUP); if (T < 10) return null;
  const tune = tuning(frames, binHz), bank = Array.from({ length: BANDS }, (_, b) => {
    const w = []; let sum = 0, near = 1, gap = 9;
    for (let k = 1; k < frames[0].length; k++) { const d = Math.abs(69 + 12 * Math.log2(k * binHz / 440) - tune - LO - b); if (d < gap) { gap = d; near = k; } if (d < 0.6) { w.push([k, 1 - d / 0.6]); sum += 1 - d / 0.6; } }
    if (!w.length) { w.push([near, 1]); sum = 1; }
    return w.map(([k, v]) => [k, v / sum]);
  });
  const S = new Float32Array(n * BANDS), tops = new Float32Array(n);
  for (let t = 0; t < n; t++) for (let b = 0; b < BANDS; b++) { let v = 0; for (const [k, w] of bank[b]) v += frames[t][k] * w; S[t * BANDS + b] = v; if (v > tops[t]) tops[t] = v; }
  const mid = tops.slice().sort()[n >> 1] + 1e-9, row = new Float32Array(BANDS), old = new Float32Array(BANDS), C = new Float32Array(T * D);
  if (mid < 1e-6) return null; // rien que du silence
  for (let t = 0; t < T * GROUP; t++) {
    for (let b = 0; b < BANDS; b++) row[b] = Math.log1p(10 * S[t * BANDS + b] / mid);
    for (let b = 0; b < BANDS; b++) {
      let near = 0; for (let k = b - 4; k <= b + 4; k++) near += row[Math.max(0, Math.min(BANDS - 1, k))];
      const v = Math.max(0, row[b] - near / 9), rise = t ? Math.max(0, v - old[b]) : 0; old[b] = v;
      C[Math.floor(t / GROUP) * D + (LO + b) % 12] += v / 2 + 2 * rise;
    }
  }
  return unit(C, T);
}
// la même suite, à partir des notes écrites d'un morceau
export function shapeOf(notes) {
  const rate = FINE, T = Math.ceil(Math.max(...notes.map((n) => n.end)) * rate / GROUP) + 1, X = new Float32Array(T * GROUP * BANDS), C = new Float32Array(T * D);
  for (const n of notes) {
    const b = n.midi - LO, a = Math.floor(n.t * rate), z = Math.max(a + 1, Math.floor(n.end * rate)); if (b < 0 || b >= BANDS) continue;
    for (let t = a; t < z; t++) X[t * BANDS + b] = Math.max(X[t * BANDS + b], Math.exp(-(t - a) / (rate * 1.2)) * (n.hand === 'R' ? 1.5 : 1));
  }
  // un son réel fait aussi entendre l'octave, la quinte et la tierce au-dessus
  for (let t = 0; t < T; t++) for (let b = 0; b < BANDS; b++) {
    let v = 0; for (let g = 0; g < GROUP; g++) { const o = (t * GROUP + g) * BANDS; v += X[o + b] + (b > 11 ? 0.5 * X[o + b - 12] : 0) + (b > 18 ? 0.45 * X[o + b - 19] : 0) + (b > 23 ? 0.3 * X[o + b - 24] : 0) + (b > 27 ? 0.25 * X[o + b - 28] : 0); }
    C[t * D + (LO + b) % 12] += Math.sqrt(v / GROUP);
  }
  return unit(C, T);
}

// --- l'index : pour chaque morceau, son nom, sa longueur, puis ses hauteurs sur 4 bits ---
// common : ce que chaque morceau obtient en moyenne face aux autres, pour ne pas favoriser ceux qui ressemblent à tout
export function pack(list, common = {}) {
  const head = new TextEncoder().encode(JSON.stringify(list.map(([id, C]) => [id, C.length / D, common[id] || 0]))), bytes = list.reduce((a, [, C]) => a + C.length / 2, 0), out = new Uint8Array(4 + head.length + bytes);
  new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4); let at = 4 + head.length;
  for (const [, C] of list) for (let i = 0; i < C.length; i += 2) out[at++] = (q(C[i]) << 4) | q(C[i + 1]);
  return out;
}
const q = (v) => Math.max(0, Math.min(15, Math.round(v * 12) + 4));
export function unpack(buf) {
  const b = new Uint8Array(buf), n = new DataView(b.buffer, b.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))); let at = 4 + n;
  return head.map(([id, T, common]) => {
    const C = new Float32Array(T * D); for (let i = 0; i < C.length; i += 2) { const v = b[at++]; C[i] = ((v >> 4) - 4) / 12; C[i + 1] = ((v & 15) - 4) / 12; }
    return entry(id, C, common);
  });
}
export const entry = (id, C, common = 0) => ({ id, common, at: TEMPI.map((k) => stretch(C, C.length / D, k)) });
// un tempo k fois plus rapide, et une version deux fois plus grossière pour le premier tri
function stretch(C, T, k) {
  const n = Math.max(2, Math.floor(T / k)), F = new Float32Array(n * D);
  for (let t = 0; t < n; t++) { const a = t * k, z = Math.min(T, a + k); let w = 0; for (let j = Math.floor(a); j < z; j++) { const p = Math.min(z, j + 1) - Math.max(a, j); if (p <= 0) continue; w += p; for (let d = 0; d < D; d++) F[t * D + d] += p * C[j * D + d]; } if (w) for (let d = 0; d < D; d++) F[t * D + d] /= w; }
  return { fine: norm(F, n), rough: half(F, n) };
}
function norm(F, n) { for (let t = 0; t < n; t++) { let e = 0; for (let d = 0; d < D; d++) e += F[t * D + d] ** 2; e = Math.sqrt(e) || 1; for (let d = 0; d < D; d++) F[t * D + d] /= e; } return F; }
function half(F, n) { const m = n >> 1, H = new Float32Array(m * D); for (let i = 0; i < m * D; i++) { const o = Math.floor(i / D) * 2 * D + (i % D); H[i] = F[o] + F[o + D]; } return norm(H, m); }
const turn = (Q, r) => { const o = new Float32Array(Q.length); for (let i = 0; i < Q.length; i++) o[i - (i % D) + ((i % D) + r) % D] = Q[i]; return o; };

// la ressemblance du meilleur passage : chaque image entendue avance d'une image, d'une demie ou de deux dans le morceau
let W = [];
function along(Q, R) {
  const n = Q.length / D, m = R.length / D;
  if (!W.length || W[0].length < m) W = Array.from({ length: 5 }, () => new Float32Array(m));
  let [a, b, c, was, now] = W;
  for (let i = 0; i < n; i++) {
    const o = i * D, q0 = Q[o], q1 = Q[o + 1], q2 = Q[o + 2], q3 = Q[o + 3], q4 = Q[o + 4], q5 = Q[o + 5], q6 = Q[o + 6], q7 = Q[o + 7], q8 = Q[o + 8], q9 = Q[o + 9], qa = Q[o + 10], qb = Q[o + 11];
    for (let j = 0, r = 0; j < m; j++, r += D) {
      const s = q0 * R[r] + q1 * R[r + 1] + q2 * R[r + 2] + q3 * R[r + 3] + q4 * R[r + 4] + q5 * R[r + 5] + q6 * R[r + 6] + q7 * R[r + 7] + q8 * R[r + 8] + q9 * R[r + 9] + qa * R[r + 10] + qb * R[r + 11];
      let v = 0;
      if (i) {
        v = j ? b[j - 1] : -1e9;
        if (j > 1 && b[j - 2] - STRAY > v) v = b[j - 2] - STRAY;
        if (i > 1 && j && a[j - 1] + was[j] - STRAY > v) v = a[j - 1] + was[j] - STRAY;
      }
      c[j] = v + s; now[j] = s;
    }
    const t = a; a = b; b = c; c = t; const u = was; was = now; now = u;
  }
  let best = -1e9; for (let j = 0; j < m; j++) if (b[j] > best) best = b[j];
  return best / n;
}

// un même air sous deux arrangements ne se fait pas concurrence
const SAME = { 'ex-ode': 'ode' }, tune = (id) => SAME[id] || id;
// rend les morceaux du plus ressemblant au moins ressemblant : [{ id, score }]
export function rank(Q, index, keep = 14) {
  const R = half(Q, Q.length / D), rough = [], turns = Array.from({ length: 12 }, (_, r) => turn(R, r));
  for (const p of index) for (let k = 0; k < p.at.length; k++) for (let r = 0; r < 12; r++) rough.push([along(turns[r], p.at[k].rough) - p.common, p, k, r]);
  rough.sort((x, y) => y[0] - x[0]);
  const best = new Map(), tried = new Map(), full = new Map();
  for (const [, p, k, r] of rough) {
    const c = tried.get(p) || 0; if (c >= 3 || (!c && tried.size >= keep)) continue; tried.set(p, c + 1);
    if (!full.has(r)) full.set(r, turn(Q, r));
    best.set(p.id, Math.max(best.get(p.id) ?? -1, along(full.get(r), p.at[k].fine) - p.common));
  }
  return [...best].map(([id, score]) => ({ id, score })).sort((x, y) => y.score - x.score);
}
// plusieurs passages écoutés, le premier de tant de secondes : { best, sure, near }. Plus on en a entendu, moins il faut d'avance pour être sûr.
const LEAD = [0, 0.06, 0.06, 0.05], HASTE = 0.07;
// les accords du Canon sont ceux d'innombrables chansons d'aujourd'hui : pour lui, il faut une avance bien plus nette
const LOOPED = { canon: 0.09 };
export function verdict(heard, secs = 20) {
  if (!heard.length || !heard[0].length) return { best: null, sure: false, near: [] };
  const ids = new Set(heard.flat().map((x) => x.id)), all = [...ids].map((id) => ({ id, score: heard.reduce((a, l) => a + (l.find((x) => x.id === id)?.score ?? l[l.length - 1].score - 0.01), 0) / heard.length })).sort((x, y) => y.score - x.score);
  const near = all.filter((x, i) => all.findIndex((y) => tune(y.id) === tune(x.id)) === i), lead = near.length > 1 ? near[0].score - near[1].score : 1;
  return { best: near[0].id, sure: near[0].score > FLOOR && lead > Math.max(LOOPED[near[0].id] || 0, secs < 19 ? HASTE : LEAD[Math.min(3, heard.length)]), near: near.slice(0, 3).map((x) => x.id), lead, score: near[0].score };
}
const FLOOR = 0.55; // en dessous, ce n'est sans doute pas de la musique connue

// l'écoute au micro : après tant de secondes, on compare ces passages (de, à). Au-delà d'une minute, toujours les soixante dernières secondes.
const PLAN = { 10: [[0, 10]], 15: [[0, 15]], 20: [[0, 20]], 30: [[0, 20], [10, 30]], 40: [[0, 20], [20, 40]] };
export const looks = (s) => PLAN[s] || (s >= 60 && s % 20 === 0 ? [[s - 60, s - 40], [s - 40, s - 20], [s - 20, s]] : null);
// dans un enregistrement : trois passages de vingt secondes, bien répartis
export function spots(secs) { if (secs < 24) return [[0, Math.min(20, secs)]]; const n = Math.min(3, Math.floor(secs / 20)); return Array.from({ length: n }, (_, i) => { const a = (secs - 20) * (n > 1 ? i / (n - 1) * 0.9 : 0); return [a, a + 20]; }); }
// ce qu'on entend, vingt images par seconde quoi qu'il arrive à l'horloge ; le silence du début ne compte pas
export class Tape {
  constructor(rate, size) { this.fft = makeFFT(size); this.full = new Float32Array(size / 2); this.keep = binsFor(rate / size); this.binHz = rate / size; this.frames = []; this.from = null; }
  add(x, now) {
    let e = 0; for (const v of x) e += v * v; if (this.from === null && Math.sqrt(e / x.length) < 0.0015) return;
    this.from ??= now; this.fft(x, this.full); const f = this.full.slice(0, this.keep), n = Math.floor((now - this.from) / 1000 * FINE) + 1;
    while (this.frames.length < n) this.frames.push(f);
  }
  get secs() { return this.frames.length / FINE; }
  cut(a, b) { return { frames: this.frames.slice(Math.round(a * FINE), Math.round(b * FINE)), binHz: this.binHz }; }
}
