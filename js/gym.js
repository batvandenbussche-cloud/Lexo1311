// De petits exercices de deux minutes, fabriqués pour ce qui accroche chez la personne. Quand on connaît l'endroit du morceau,
// l'exercice reprend le même geste, d'abord plus petit, puis le vrai, puis un peu plus loin sur le clavier.
import { groups } from './prof.js';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
// la touche blanche à k degrés de celle-ci
const up = (m, k) => { let i = Math.floor(m / 12) * 7 + WHITE.filter((w) => w <= m % 12).length - 1 + k; return Math.floor(i / 7) * 12 + WHITE[((i % 7) + 7) % 7]; };
const flat = (m) => (WHITE.includes(m % 12) ? m : m - 1);
const ON = (m) => m >= 21 && m <= 108; // les touches d'un piano
const clamp = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

// bars : une liste de mesures à quatre temps, chacune faite de [notes, durée, doigt imposé]
function sheet(bars, hand, other = null) {
  const lay = (l) => { const out = []; let b = 0; for (const bar of l) { let q = b; for (const [m, d, f] of bar) { for (const midi of [m].flat()) if (midi) out.push({ beat: q, dur: d, midi, vel: 80, ch: 0, ...(f ? { f0: f } : {}) }); q += d; } b += 4; } return out; };
  const a = lay(bars), b = other ? lay(other) : [];
  return { sure: true, tracks: [{ name: 'Main droite', notes: hand === 'R' ? a : b }, { name: 'Main gauche', notes: hand === 'R' ? b : a }], tempos: [{ beat: 0, spq: 0.75 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [{ beat: 0, fifths: 0 }], pedals: [] };
}

// le geste qui accroche dans le morceau, si on le connaît : { from, to }, deux groupes de notes de la même main
function gesture(song, spot, hand) {
  if (!song || !spot) return null;
  const g = groups(song, hand, spot.a - 1, spot.b), i = g.findIndex((x) => Math.abs(x.beat - (spot.at ?? spot.a)) < 0.05);
  return i > 0 ? { from: g[i - 1], to: g[i] } : null;
}

const MAKE = {
  leap(hand, x) {
    // l'aller et le retour, deux fois. Toujours plus loin, puis le vrai saut, un peu à côté, et encore le vrai
    let a = x ? (hand === 'L' ? x.from.lo : x.from.hi) : hand === 'L' ? 48 : 72, b = x ? (hand === 'L' ? x.to.lo : x.to.hi) : hand === 'L' ? 64 : 88;
    if (Math.abs(b - a) < 9) { b = a + (b >= a ? 12 : -12); if (!ON(b)) b = 2 * a - b; }
    const way = b > a ? 1 : -1, far = Math.abs(b - a), bars = [], jump = (p, q) => bars.push([[p, 1], [q, 1], [p, 1], [q, 1]]);
    for (const d of [7, 12, far]) if (d <= far && !bars.some((y) => Math.abs(y[1][0] - y[0][0]) === d)) { const q = d === far ? b : flat(a + way * d); jump(a, q); }
    // au bout du clavier, il n'y a plus de touche à côté
    for (const k of [-1, 1]) { const p = up(flat(a), k), q = up(flat(b), k); if (ON(p) && ON(q)) jump(p, q); }
    bars.push([[[a], 2], [[b], 2]]);
    return sheet(bars, hand);
  },
  chord(hand, x) {
    const base = x && x.to.notes.length > 2 ? clamp(flat(x.to.lo), hand === 'L' ? 45 : 57, hand === 'L' ? 57 : 72) : hand === 'L' ? 48 : 60, tri = (k) => [0, 2, 4].map((i) => up(base, k + i)), bars = [];
    // les notes une à une, puis ensemble : la main garde la forme
    for (const k of [0, 1, 0]) { const [p, q, r] = tri(k); bars.push([[p, 1], [q, 1], [r, 1], [[p, q, r], 1]]); }
    for (const [i, j] of [[0, 1], [2, 1], [0, 3], [4, 0]]) bars.push([[tri(i), 2], [tri(j), 2]]);
    if (x && x.to.notes.length > 2) { const c = x.to.notes.map((n) => n.midi).sort((a, b) => a - b); bars.push([...c.slice(0, 3).map((m) => [m, 1]), [c, 1]], [[c, 2], [c, 2]]); }
    return sheet(bars, hand);
  },
  pair(hand) {
    const base = hand === 'L' ? 48 : 60, two = (k, w = 2) => [up(base, k), up(base, k + w)], bars = [[[two(0), 2], [two(0), 2]], [[two(0), 1], [two(1), 1], [two(2), 1], [two(1), 1]], [[two(0), 1], [two(2), 1], [two(1), 1], [two(0), 1]]];
    bars.push([[two(0, 5), 1], [two(1, 5), 1], [two(0, 5), 2]], [[two(0, 5), 1], [two(1, 5), 1], [two(2, 5), 1], [two(1, 5), 1]], [[two(0), 1], [two(0, 5), 1], [two(0), 2]]);
    return sheet(bars, hand);
  },
  thumb(hand) {
    // main droite : le pouce passe en montant ; main gauche : en descendant. D'abord les trois notes autour du pouce, puis la gamme
    const d = hand === 'L' ? -1 : 1, n = (k) => up(60, d * k), F = [1, 2, 3, 1, 2, 3, 4, 5], run = (l, w) => l.map((k) => [n(k), w, F[k]]);
    const bars = [[...run([2, 3], 1), [n(2), 2, 3]], [...run([1, 2], 1), [n(3), 2, 1]], run([1, 2, 3, 4], 1), run([4, 3, 2, 1], 1)];
    bars.push(run([0, 1, 2, 3, 4, 5, 6, 7], 0.5), run([7, 6, 5, 4, 3, 2, 1, 0], 0.5), [[n(0), 4, 1]]);
    return sheet(bars, hand);
  },
  black(hand) {
    const b = hand === 'L' ? 48 : 60, w = (...l) => l.map((k) => [b + k, 1]);
    return sheet([w(0, 1, 2, 1), w(2, 3, 4, 3), w(5, 6, 7, 6), w(6, 8, 10, 8), w(1, 3, 6, 3), [[b + 1, 1], [b + 3, 1], [b, 2]]], hand);
  },
  both() {
    // en miroir, puis une main tient pendant que l'autre bouge, puis l'inverse
    const r = (...l) => l.map((k) => [up(60, k), 4 / l.length]), l = (...q) => q.map((k) => [up(48, k), 4 / q.length]);
    return sheet([r(0, 1, 2, 3), r(4, 3, 2, 1), r(0, 2), r(0, 1, 2, 3), r(4, 2), r(4, 3, 2, 1), r(0, 2, 4, 2), r(0)], 'R', [l(4, 3, 2, 1), l(0, 1, 2, 3), l(0, 1, 2, 3), l(0, 4), l(0, 2, 4, 2), l(0, 4), l(0, 4), l(0)]);
  },
};
const SHORT = { leap: 'Grand saut', pair: 'Notes doubles', black: 'Touches noires', both: 'Deux mains' }; // pour un petit écran
const TITLE = { leap: 'Viser un grand saut', chord: 'Poser un accord', pair: 'Deux notes d’un coup', thumb: 'Passer le pouce', black: 'Les touches noires', both: 'Les deux mains ensemble' };
// kind : le geste. Rend { title, raw, hands, hand } ; raw se construit comme n'importe quel morceau, avec ces mains
export function exercise(kind, hand, { song, spot } = {}) {
  const h = kind === 'both' ? 'both' : hand || 'R';
  return { title: TITLE[kind], short: SHORT[kind] || TITLE[kind], hand: h, hands: ['R', 'L'], raw: MAKE[kind](h === 'both' ? 'R' : h, kind === 'leap' || kind === 'chord' ? gesture(song, spot, h) : null) };
}
