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

function hand(notes, side) {
  const groups = [];
  for (const n of notes) { const g = groups[groups.length - 1]; if (g && n.beat - g.beat < 0.04) g.notes.push(n); else groups.push({ beat: n.beat, t: n.t, notes: [n] }); }
  let prev = null;
  for (const g of groups) {
    // la main gauche est le miroir de la droite
    g.notes.sort((a, b) => side * (a.midi - b.midi));
    g.play = g.notes.filter((n, i, a) => !i || n.midi !== a[i - 1].midi);
    if (g.play.length > 5) g.play = [...g.play.slice(0, 4), g.play[g.play.length - 1]];
    g.ks = g.play.map((n) => side * n.midi); g.bl = g.play.map((n) => black(n.midi));
    g.opt = COMBOS[g.ks.length].map((f) => ({ f, own: shape(g.ks, f, g.bl), pos: place(g.ks, f) }));
    for (const o of g.opt) {
      if (!prev) { o.cost = o.own; continue; }
      const calm = Math.min(1, 0.35 / Math.max(0.05, g.t - prev.t)); // le temps de déplacer la main rend le saut facile
      let best = Infinity;
      for (const p of prev.opt) {
        let c = Math.abs(o.pos - p.pos) * 0.35;
        if (g.ks.length === 1 && prev.ks.length === 1) c += Math.min(16, pair(p.f[0], o.f[0], g.ks[0] - prev.ks[0]));
        else for (let i = 0; i < g.ks.length; i++) { const k = p.f.indexOf(o.f[i]); if (k >= 0 && prev.ks[k] !== g.ks[i]) c += Math.min(2.5, Math.abs(prev.ks[k] - g.ks[i]) * 0.5); }
        // un doigt qui tient encore sa touche ne peut pas en jouer une autre
        prev.play.forEach((n, k) => { if (n.end > g.t + 0.12) { const i = o.f.indexOf(p.f[k]); if (i >= 0 && g.ks[i] !== prev.ks[k]) c += 6; } });
        // le pouce qui passe évite les touches noires
        if (g.ks.length === 1 && prev.ks.length === 1 && o.f[0] === 1 && p.f[0] > 1 && g.ks[0] > prev.ks[0] && g.bl[0]) c += 3;
        const t = p.cost + c * (0.35 + 0.65 * calm);
        if (t < best) { best = t; o.from = p; }
      }
      o.cost = best + o.own;
    }
    prev = g;
  }
  if (!prev) return;
  let o = prev.opt.reduce((a, b) => (b.cost < a.cost ? b : a));
  for (let i = groups.length - 1; i >= 0; i--) { groups[i].play.forEach((n, k) => { n.f = o.f[k]; }); o = o.from; }
}

export function addFingers(song) {
  if (song.fingered) return song;
  hand(song.notes.filter((n) => n.hand === 'R'), 1);
  hand(song.notes.filter((n) => n.hand === 'L'), -1);
  song.fingered = true;
  return song;
}
