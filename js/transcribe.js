// D'un enregistrement de piano vers un morceau à jouer : ce que les oreilles entendent, puis la pulsation et les mesures.
// Tout se passe sur l'appareil : le son n'est envoyé nulle part.
import { Ear, LONGEST } from './ear.js';

const FPS = 50, KEYS = 88, LEAD = 150, WARM = 25; // l'oreille met trois secondes à bien se régler sur la pièce

export const frames = (x, rate) => Math.max(0, Math.floor((x.length - LONGEST) / Math.round(rate / FPS)) + 1);
// l'accord du piano se trouve sur le début, avant de tout écouter
export function pitchOf(x, rate, weights) { const e = new Ear(rate, weights); e.hear(x.subarray(0, WARM * rate), () => {}); return e.tuned; }
// ce que l'oreille entend de l'image a à l'image b : pour chaque touche, « vient d'être frappée » et « sonne »
export function hearPart(x, rate, weights, tuned, a, b, progress = () => {}) {
  const ear = new Ear(rate, weights), hop = ear.hop, from = Math.max(0, a - LEAD), on = new Float32Array((b - a) * KEYS), up = new Float32Array((b - a) * KEYS);
  ear.tune(tuned); ear.listen = () => {};
  let f = from;
  ear.hear(x.subarray(from * hop, (b - 1) * hop + LONGEST), () => { if (f >= a && f < b) { on.set(ear.on, (f - a) * KEYS); up.set(ear.up, (f - a) * KEYS); } if (++f % 50 === 0) progress(50); });
  return { on, up };
}
// un silence au bout, pour entendre la dernière note jusqu'à la fin, et un enregistrement trop faible remonté
export function ready(x, rate) {
  let top = 0; for (let i = 0; i < x.length; i++) top = Math.max(top, Math.abs(x[i]));
  const y = new Float32Array(x.length + LONGEST + (rate >> 1)), g = top > 0.0005 ? 0.7 / top : 1;
  for (let i = 0; i < x.length; i++) y[i] = x[i] * g;
  return y;
}

// x : le son préparé par ready(). on, up : ce que l'oreille en a entendu. Rend les notes { midi, t, end, vel }, en secondes
export function notesOf(on, up, x, rate) {
  const T = on.length / KEYS, lag = LONGEST / rate - 0.115, out = [], at = (a, t, k) => a[t * KEYS + k];
  for (let k = 0; k < KEYS; k++) {
    let cur = null, last = -99;
    const stop = (t) => { if (cur) { cur.end = Math.max(cur.t + 0.06, t / FPS + lag); out.push(cur); cur = null; } };
    for (let t = 1; t < T - 5; t++) {
      const v = at(on, t, k);
      // une touche qui sonne encore ne compte de nouveau que si l'attaque est franche ; une attaque faible, que si la touche se taisait depuis deux secondes
      if (v > (t - last < 30 && cur ? 0.86 : t - last < 100 ? 0.55 : 0.4) && v >= at(on, t - 1, k) && v > at(on, t + 1, k) && t - last > 4) { stop(t - 1); cur = { midi: 21 + k, t: Math.max(0, t / FPS + lag), end: 0, sure: v }; last = t; continue; }
      if (cur && ((t - last > 4 && at(up, t, k) < 0.35 && at(up, t + 1, k) < 0.35) || t - last > 12 * FPS)) stop(t);
    }
    stop(T - 1);
  }
  out.sort((a, b) => a.t - b.t || a.midi - b.midi);
  // une octave fantôme : au même instant, bien moins sûre que la note du dessous
  const keep = out.filter((n, i) => {
    if (n.sure > 0.8) return true;
    for (const d of [-1, 1]) for (let j = i + d; out[j] && Math.abs(out[j].t - n.t) < 0.07; j += d) if ([12, 19, 24].includes(n.midi - out[j].midi) && out[j].sure > n.sure + 0.1) return false;
    return true;
  });
  // la force : l'énergie juste après l'attaque, comparée au reste du morceau
  const power = (t) => { let s = 0; const a = Math.max(0, Math.round((t + 0.01) * rate)), b = Math.min(x.length, a + Math.round(0.07 * rate)); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const P = keep.map((n) => power(n.t)), top = [...P].sort((a, b) => a - b)[Math.floor(P.length * 0.95)] || 1;
  return keep.map(({ midi, t, end }, i) => ({ midi, t, end, vel: Math.round(Math.max(28, Math.min(112, 100 + 34 * Math.log10(P[i] / top + 1e-4)))) }));
}
// un piano seul ? Avec une voix ou un groupe, l'oreille hésite sur beaucoup de touches et ses attaques ne sont pas franches
export function alone(on, up) {
  const T = on.length / KEYS; let clear = 0, shy = 0, held = 0, vague = 0;
  for (let i = KEYS; i < (T - 1) * KEYS; i++) {
    const v = on[i], u = up[i];
    if (v > 0.2 && v >= on[i - KEYS] && v > on[i + KEYS]) { if (v > 0.55) clear++; else shy++; }
    if (u > 0.2) { held++; if (u < 0.8) vague++; }
  }
  const doubt = shy / Math.max(1, shy + clear), blur = vague / Math.max(1, held);
  return !((doubt > 0.45 && blur > 0.88) || (doubt > 0.6 && blur > 0.8)); // aucun des 32 passages de piano essayés n'est pris pour un groupe
}
// tout d'un coup, sur place
export function transcribe(x, rate, weights) { const y = ready(x, rate), { on, up } = hearPart(y, rate, weights, pitchOf(y, rate, weights), 0, frames(y, rate)); return notesOf(on, up, y, rate); }

// Deux oreilles se vérifient l'une l'autre. Le grand réseau trouve presque tout, mais ajoute des échos : on ne garde
// que ce dont il est sûr, ou que l'oreille du micro a entendu aussi. on : ce que cette oreille a entendu
export function agree(fine, on, rate) {
  const lag = LONGEST / rate - 0.115, last = new Map(), out = [];
  for (const n of fine) {
    if (n.sure <= 0.8) {
      let m = 0; const c = Math.round((n.t - lag) * FPS);
      for (let t = c - 4; t <= c + 4; t++) m = Math.max(m, on[t * KEYS + n.midi - 21] || 0);
      if (m <= (n.sure < 0.6 ? 0.5 : 0.1)) continue; // hésitante pour l'une, presque muette pour l'autre : une fausse note
    }
    // deux attaques de la même touche en moins d'un dixième de seconde : c'est une seule note, comptée deux fois
    const p = last.get(n.midi);
    if (p && n.t - p.t < 0.1) { if (n.sure > p.sure + 0.15) Object.assign(p, { t: n.t, vel: n.vel, sure: n.sure }); p.end = Math.max(p.end, n.end); continue; }
    const q = { ...n }; last.set(n.midi, q); out.push(q);
  }
  return out.map(({ midi, t, end, vel }) => ({ midi, t, end, vel })).sort((a, b) => a.t - b.t || a.midi - b.midi);
}

// la pulsation : le pas le plus régulier, puis le chemin qui passe au mieux par les attaques, même si le tempo respire
export function pulse(notes) {
  const F = 100, end = Math.max(...notes.map((n) => n.t)) + 1, L = Math.ceil(end * F) + 1, env = new Float32Array(L);
  for (const n of notes) { const w = 1 + (n.midi < 55 ? 0.6 : 0) + Math.min(0.8, n.end - n.t); for (let d = -4; d <= 4; d++) { const i = Math.round(n.t * F) + d; if (i >= 0 && i < L) env[i] += w * Math.exp(-d * d / 6); } }
  for (let i = 0; i < L; i++) env[i] = Math.sqrt(env[i]);
  const mean = env.reduce((a, b) => a + b, 0) / L; let best = 60, score = -1;
  for (let lag = 28; lag <= 130; lag++) {
    let s = 0; for (const [m, w] of [[1, 1], [2, 0.6], [4, 0.4]]) { let q = 0, c = 0; for (let i = 0; i + m * lag < L; i++) { q += (env[i] - mean) * (env[i + m * lag] - mean); c++; } s += w * q / Math.max(1, c); }
    s *= Math.exp(-0.5 * (Math.log2(lag / 62) / 0.7) ** 2);
    if (s > score) { score = s; best = lag; }
  }
  const D = new Float32Array(L), from = new Int32Array(L).fill(-1);
  for (let i = 0; i < L; i++) {
    let b = 0, a = -1;
    for (let j = Math.max(0, i - 2 * best); j <= i - Math.round(best / 2); j++) { const v = D[j] - 5 * Math.log((i - j) / best) ** 2; if (v > b || a < 0) { b = v; a = j; } }
    D[i] = env[i] + (a < 0 ? 0 : b); from[i] = a < 0 || (b <= 0 && i < 2 * best) ? -1 : a;
  }
  let i = L - 1; for (let j = Math.max(0, L - 1 - best); j < L; j++) if (D[j] > D[i]) i = j;
  const beats = []; for (; i >= 0; i = from[i]) beats.unshift(i / F);
  // la première note ne doit pas tomber avant la première pulsation, ni la dernière après la fin
  const step = best / F; while (beats[0] > notes[0].t + 0.06) beats.unshift(beats[0] - Math.min(step, beats[1] - beats[0] || step));
  while (beats[beats.length - 1] < end) beats.push(beats[beats.length - 1] + step);
  return beats;
}

// rend un morceau brut, comme celui d'un fichier MIDI : temps en noires, tempo de chaque temps, mesures à 3 ou 4 temps
export function toScore(notes) {
  if (notes.length < 4) return null;
  const beats = pulse(notes), at = (t) => { let i = beats.findIndex((b) => b > t) - 1; if (i < 0) i = t < beats[0] ? 0 : beats.length - 2; return i + (t - beats[i]) / (beats[i + 1] - beats[i]); };
  const N = notes.map((n) => ({ midi: n.midi, vel: n.vel, x: at(n.t), y: at(n.end) }));
  // où tombe le premier temps : là où il y a des basses, des accords et des notes longues
  const acc = new Float32Array(beats.length + 4); for (const n of N) { const b = Math.round(n.x); if (Math.abs(n.x - b) < 0.2 && b >= 0) acc[b] += (n.midi < 52 ? 2 : 0.7) + Math.min(1, (n.y - n.x) / 3) + n.vel / 200; }
  let meter = 4, phase = 0, top = -1;
  for (const m of [4, 3]) for (let p = 0; p < m; p++) { let s = 0, c = 0, r = 0, d = 0; for (let b = 0; b < beats.length; b++) if ((b - p) % m === 0) { s += acc[b]; c++; } else { r += acc[b]; d++; } const v = s / Math.max(1, c) / (r / Math.max(1, d) + 0.5) * (m === 4 ? 1.06 : 1); if (v > top) { top = v; meter = m; phase = p; } }
  const shift = (meter - phase) % meter;
  // chaque temps se partage en 1, 2, 3 ou 4 : le partage qui déplace le moins les notes
  const cells = new Map(); for (const n of N) { const b = Math.floor(n.x + 0.1); if (!cells.has(b)) cells.set(b, []); cells.get(b).push(n); }
  for (const [b, list] of cells) {
    let g = 4, cost = 1e9;
    for (const [d, tax] of [[1, 0], [2, 0.01], [3, 0.028], [4, 0.024], [6, 0.05], [8, 0.055]]) {
      const pos = list.map((n) => Math.round((n.x - b) * d)); let c = tax; list.forEach((n, i) => { c += Math.abs(n.x - b - pos[i] / d) / list.length; });
      // deux attaques qui se suivent ne doivent pas se confondre
      list.forEach((n, i) => { for (let j = 0; j < i; j++) if (pos[i] === pos[j] && (list[j].midi === n.midi || Math.abs(n.x - list[j].x) > 0.14)) c += 0.06; });
      if (c < cost) { cost = c; g = d; }
    }
    for (const n of list) n.beat = b + Math.round((n.x - b) * g) / g;
  }
  const seen = new Set(), clean = [];
  for (const n of N.sort((a, b) => a.beat - b.beat || b.vel - a.vel)) {
    if (n.beat < 0) n.beat = 0;
    const key = `${n.midi} ${n.beat.toFixed(3)}`; if (seen.has(key)) continue; seen.add(key);
    clean.push({ beat: n.beat + shift, real: +(Math.max(0, n.x) + shift).toFixed(4), dur: Math.max(0.125, Math.round((n.y - n.x) * 4) / 4 || 0.25), midi: n.midi, vel: n.vel, ch: 0 });
  }
  const next = new Map(); for (let i = clean.length - 1; i >= 0; i--) { const n = clean[i], q = next.get(n.midi); if (q !== undefined && n.beat + n.dur > q) n.dur = Math.max(0.1, q - n.beat); next.set(n.midi, n.beat); }
  // un tempo par temps : à l'écoute, on retrouve la respiration de l'interprétation
  const tempos = beats.slice(1).map((b, i) => ({ beat: i + shift, spq: Math.max(0.2, Math.min(3, b - beats[i])) }));
  tempos[0].beat = 0;
  return { tracks: [{ name: 'Piano', notes: clean, ch: 0, prog: 0 }], tempos, timesigs: [{ beat: 0, num: meter, den: 4 }], keysigs: [{ beat: 0, fifths: keyOf(clean) }], pedals: [] };
}
// l'armure : les sept notes les plus entendues
function keyOf(notes) {
  const h = new Float32Array(12); for (const n of notes) h[n.midi % 12] += Math.min(2, n.dur) + 0.3;
  let best = 0, top = -1;
  for (let f = -6; f <= 6; f++) { let s = 0; for (let d = -1; d < 6; d++) s += h[(((f + d) * 7) % 12 + 12) % 12]; s -= Math.abs(f) * 1e-3 * s; if (s > top) { top = s; best = f; } }
  return best;
}
