import { WEIGHTS } from './finger-weights.js';
// Doigtés proposés : le chemin le moins coûteux pour chaque main, note après note.
// Écarts entre deux doigts d'une main droite, en demi-tons : [extrême, confortable, naturel, naturel, confortable, extrême]
const SPAN = { 12: [-5, -3, 1, 5, 8, 10], 13: [-4, -2, 3, 7, 10, 12], 14: [-3, -1, 5, 9, 12, 14], 15: [-1, 1, 7, 10, 13, 15], 23: [1, 1, 1, 2, 3, 5], 24: [1, 1, 3, 4, 5, 7], 25: [2, 2, 5, 6, 8, 10], 34: [1, 1, 1, 2, 2, 4], 35: [1, 1, 3, 4, 5, 7], 45: [1, 1, 1, 2, 3, 5] };
const black = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const WEAK = [0, 0, 0, 0, 1, 0.6];

// d : intervalle de la touche du doigt i à celle du doigt j
function pair(i, j, d) {
  if (i === j) return d === 0 ? 0 : 5 + Math.abs(d) * 0.5;
  if (i > j) { [i, j] = [j, i]; d = -d; }
  if (d === 0) return 4;
  const [xp, xc, xr, yr, yc, yp] = SPAN[i * 10 + j];
  let c = 0;
  if (d < xr) c += xr - d; if (d > yr) c += d - yr;
  if (d < xc) c += (xc - d) * 2; if (d > yc) c += (d - yc) * 2;
  if (d < xp) c += (xp - d) * 6; if (d > yp) c += (d - yp) * 6;
  return c;
}
const COMBOS = [[]];
for (let k = 1; k <= 5; k++) { const out = []; const go = (a, f) => { if (a.length === k) { out.push(a); return; } for (let x = f; x <= 5; x++) go([...a, x], x + 1); }; go([], 1); COMBOS.push(out); }

function shape(ks, f, bl) {
  let c = 0;
  for (let i = 0; i < ks.length; i++) {
    c += WEAK[f[i]] * (ks.length === 1 ? 1 : 0.3);
    if (f[i] === 1 && bl[i]) c += ks.length === 1 ? 2.5 : 1;
    if (f[i] === 5 && bl[i]) c += 0.8;
    if (i) c += pair(f[i - 1], f[i], ks[i] - ks[i - 1]) * 0.8;
  }
  if (ks.length > 2) c += pair(f[0], f[f.length - 1], ks[ks.length - 1] - ks[0]) * 0.5;
  return c;
}
const REST = [0, 0, 2, 4, 5, 7];
const place = (ks, f) => ks.reduce((t, k, i) => t + k - REST[f[i]], 0) / ks.length;

// Corrections apprises sur les doigtés imprimés de vraies éditions (tools/train-fingers.mjs).
// Rangement : [transition doigt→doigt selon l'intervalle, selon noir/blanc, doigt seul, dans l'accord, note du haut et du bas d'un accord]
const clip = (d, m) => (d < -m ? -m : d > m ? m : d) + m;
const K = {
  step: (i, j, d) => (i * 5 + j - 6) * 25 + clip(d, 12),
  tone: (i, j, a, b) => 625 + (i * 5 + j - 6) * 4 + (a ? 2 : 0) + (b ? 1 : 0),
  one: (f, b) => 725 + (f - 1) * 2 + (b ? 1 : 0),
  in: (i, j, d) => 735 + (i * 5 + j - 6) * 13 + Math.min(12, d),
  inb: (f, b) => 1060 + (f - 1) * 2 + (b ? 1 : 0),
  top: (i, j, d) => 1070 + (i * 5 + j - 6) * 15 + clip(d, 7),
  low: (i, j, d) => 1445 + (i * 5 + j - 6) * 15 + clip(d, 7),
};
export const SIZE = 1820;

// add(index, facteur) reçoit chaque trait utilisé ; sert au calcul du coût comme à l'apprentissage
function ownTraits(g, f, add) {
  if (f.length === 1) { add(K.one(f[0], g.bl[0]), 1); return; }
  for (let i = 0; i < f.length; i++) { add(K.inb(f[i], g.bl[i]), 1); if (i) add(K.in(f[i - 1], f[i], g.ks[i] - g.ks[i - 1]), 1); }
}
function moveTraits(p, a, g, b, k, add) {
  if (a.length === 1 && b.length === 1) { add(K.step(a[0], b[0], g.ks[0] - p.ks[0]), k); add(K.tone(a[0], b[0], p.bl[0], g.bl[0]), k); return; }
  const x = a.length - 1, y = b.length - 1;
  add(K.top(a[x], b[y], g.ks[y] - p.ks[x]), k); add(K.low(a[0], b[0], g.ks[0] - p.ks[0]), k);
}

export function groupsOf(notes, side) {
  const groups = [];
  for (const n of notes) { const g = groups[groups.length - 1]; if (g && n.beat - g.beat < 0.04) g.notes.push(n); else groups.push({ beat: n.beat, t: n.t, notes: [n] }); }
  for (const g of groups) {
    // la main gauche est le miroir de la droite
    g.notes.sort((a, b) => side * (a.midi - b.midi));
    g.play = g.notes.filter((n, i, a) => !i || n.midi !== a[i - 1].midi);
    if (g.play.length > 5) g.play = [...g.play.slice(0, 4), g.play[g.play.length - 1]];
    g.ks = g.play.map((n) => side * n.midi); g.bl = g.play.map((n) => black(n.midi));
  }
  return groups;
}

// chemin le moins coûteux ; `miss(n, f)` ajoute un coût quand un doigté imprimé n'est pas suivi
export function solve(groups, W, miss) {
  let prev = null;
  for (const g of groups) {
    g.opt = COMBOS[g.ks.length].map((f) => { let c = shape(g.ks, f, g.bl); if (W) ownTraits(g, f, (i, k) => { c += W[i] * k; }); if (miss) g.play.forEach((n, i) => { c += miss(n, f[i]); }); return { f, own: c, pos: place(g.ks, f) }; });
    for (const o of g.opt) {
      if (!prev) { o.cost = o.own; continue; }
      const gap = Math.max(0.05, g.t - prev.t), k = 0.35 + 0.65 * Math.min(1, 0.35 / gap); // le temps de déplacer la main rend le saut facile
      g.k = k;
      let best = Infinity;
      for (const p of prev.opt) {
        let c = Math.abs(o.pos - p.pos) * 0.35;
        if (g.ks.length === 1 && prev.ks.length === 1) c += Math.min(16, pair(p.f[0], o.f[0], g.ks[0] - prev.ks[0]));
        else for (let i = 0; i < g.ks.length; i++) { const q = p.f.indexOf(o.f[i]); if (q >= 0 && prev.ks[q] !== g.ks[i]) c += Math.min(2.5, Math.abs(prev.ks[q] - g.ks[i]) * 0.5); }
        // un doigt qui tient encore sa touche ne peut pas en jouer une autre
        prev.play.forEach((n, q) => { if (n.end > g.t + 0.12) { const i = o.f.indexOf(p.f[q]); if (i >= 0 && g.ks[i] !== prev.ks[q]) c += 6; } });
        // vite et lié : jamais le même doigt sur deux touches différentes
        if (gap < 0.35) for (let i = 0; i < g.ks.length; i++) for (let q = 0; q < prev.ks.length; q++) if (p.f[q] === o.f[i] && prev.ks[q] !== g.ks[i] && (g.ks.length === 1 || prev.ks.length === 1)) c += 7;
        // le pouce qui passe évite les touches noires
        if (g.ks.length === 1 && prev.ks.length === 1 && o.f[0] === 1 && p.f[0] > 1 && g.ks[0] > prev.ks[0] && g.bl[0]) c += 3;
        if (W) moveTraits(prev, p.f, g, o.f, 1, (i, q) => { c += W[i] * q; });
        const t = p.cost + c * k;
        if (t < best) { best = t; o.from = p; }
      }
      o.cost = best + o.own;
    }
    prev = g;
  }
  if (!prev) return [];
  let o = prev.opt.reduce((a, b) => (b.cost < a.cost ? b : a));
  const path = [];
  for (let i = groups.length - 1; i >= 0; i--) { path[i] = o.f; o = o.from; }
  return path;
}
export function traits(groups, path, add) {
  groups.forEach((g, i) => { ownTraits(g, path[i], add); if (i) moveTraits(groups[i - 1], path[i - 1], g, path[i], g.k, add); });
}

const LEARNED = WEIGHTS.length ? (() => { const w = new Float64Array(SIZE); let p = 0; for (let i = 0; i < WEIGHTS.length; i += 2) { p += WEIGHTS[i]; w[p] = WEIGHTS[i + 1] / 10; } return w; })() : null;
export function addFingers(song) {
  if (song.fingered) return song;
  for (const [h, side] of [['R', 1], ['L', -1]]) {
    const groups = groupsOf(song.notes.filter((n) => n.hand === h), side);
    // le doigté de l'édition l'emporte, sauf s'il est injouable avec ce qui l'entoure
    solve(groups, LEARNED, (n, f) => (n.f0 && n.f0 !== f ? 14 : 0)).forEach((f, i) => {
      groups[i].play.forEach((n, k) => { n.f = f[k]; });
      // une touche répétée très vite garde le même doigt ; une note de trop dans un accord prend celui de la plus proche
      for (const n of groups[i].notes) n.f ??= [...groups[i].play].sort((a, b) => Math.abs(a.midi - n.midi) - Math.abs(b.midi - n.midi))[0].f;
    });
  }
  song.fingered = true;
  return song;
}
