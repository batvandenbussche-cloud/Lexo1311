// À quel point un morceau est difficile, de 0 à 100 : vitesse, accords, écarts, sauts, mains indépendantes, touches noires, longueur.
// Les poids viennent de 45 morceaux dont le niveau est connu des profs de piano : l'écart moyen est d'un demi-niveau sur neuf.
const at = (l, q) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const BLACK = new Set([1, 3, 6, 8, 10]);
function strokes(song, h) {
  const g = [];
  for (const n of song.notes) { if (n.hand !== h) continue; const l = g[g.length - 1]; if (l && n.beat - l.beat < 0.03) l.m.push(n.midi); else g.push({ beat: n.beat, t: n.t, m: [n.midi] }); }
  for (const s of g) { const a = Math.min(...s.m), b = Math.max(...s.m); s.c = (a + b) / 2; s.w = b - a; }
  return g;
}
export function difficulty(song) {
  const R = strokes(song, 'R'), L = strokes(song, 'L'), end = Math.max(...song.notes.map((n) => n.t)), W = 4, win = [];
  // on mesure par fenêtres de quatre secondes : ce sont les endroits difficiles qui font le niveau
  for (let t = 0; t < end; t += W / 2) {
    const r = R.filter((s) => s.t >= t && s.t < t + W), l = L.filter((s) => s.t >= t && s.t < t + W), all = [...r, ...l];
    if (!all.length) continue;
    let leap = 0;
    for (const w of [r, l]) for (let i = 1; i < w.length; i++) { const d = Math.abs(w[i].c - w[i - 1].c), dt = w[i].t - w[i - 1].t; if (d > 9 && dt < 1.5) leap += (d - 9) / 12 / Math.max(0.12, dt); }
    const m = all.flatMap((s) => s.m), together = new Set(all.map((s) => Math.round(s.t * 50))).size;
    win.push({
      right: r.length / W, left: l.length / W, chord: (m.length - all.length) / W, wide: all.filter((s) => s.w >= 11).length / W, leap: leap / W,
      cross: r.length && l.length ? (together - Math.max(r.length, l.length)) / W : 0, black: m.filter((x) => BLACK.has(x % 12)).length / m.length,
    });
  }
  const v = (k, q = 0.85) => Math.sqrt(at(win.map((x) => x[k]), q));
  const grade = -1.028 + 0.303 * v('right') + 0.191 * v('left') + 0.87 * v('left', 0.5) + 0.18 * v('chord') + 0.452 * v('wide') + 0.495 * v('leap', 0.5) + 0.185 * v('cross') + 2.329 * v('black') ** 2 + 0.904 * Math.log2(1 + end / 60);
  return Math.round(Math.max(0, Math.min(100, (grade - 1) * 12.5)));
}
// quand les profs de piano donnent un niveau au morceau, de 1 à 9, il compte pour les trois quarts : la mesure ne voit ni les voix à faire chanter, ni le style
export const settle = (d, known) => (known ? Math.round(0.75 * Math.min(100, (known - 1) * 12.5) + 0.25 * d) : d);
// le niveau écrit partout, tiré du même nombre : un morceau « facile » n'est jamais plus dur qu'un « intermédiaire »
export const band = (d) => (d < 20 ? 1 : d < 35 ? 2 : d < 55 ? 3 : 4);
