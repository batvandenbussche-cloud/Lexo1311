// Règle le calcul des doigtés sur ceux imprimés dans les éditions fournies.
// Usage : node tools/train-fingers.mjs [écrire]   (sans « écrire » : seulement la mesure, sur des morceaux tenus à l'écart)
import fs from 'node:fs';
import { decode } from '../js/catalog-format.js';
import { buildSong } from '../js/song.js';
import { groupsOf, solve, traits, SIZE } from '../js/fingers.js';
const dir = new URL('../assets/pieces/', import.meta.url), sets = [];
for (const f of fs.readdirSync(dir)) {
  const j = JSON.parse(fs.readFileSync(new URL(f, dir)));
  if (!j.FR || j.FR.length + j.FL.length < 25) continue;
  const song = buildSong(decode(j)), chunks = [], seen = new Set();
  for (const [h, side] of [['R', 1], ['L', -1]]) {
    const g = groupsOf(song.notes.filter((n) => n.hand === h), side);
    for (let i = 0; i < g.length; i += 32) {
      const c = g.slice(Math.max(0, i - 4), i + 36), key = c.map((x) => x.ks.join()).join('|');
      if (c.some((x) => x.play.some((n) => n.f0)) && !seen.has(key)) { seen.add(key); chunks.push(c); }
    }
  }
  sets.push({ id: f.slice(0, -5), chunks });
}
function score(list, W) { let ok = 0, n = 0; for (const s of list) for (const c of s.chunks) solve(c, W).forEach((f, i) => c[i].play.forEach((x, k) => { if (x.f0) { n++; if (x.f0 === f[k]) ok++; } })); return [ok, n]; }
function train(list, epochs = 12, lr = 0.12) {
  const W = new Float64Array(SIZE), sum = new Float64Array(SIZE); let steps = 0, seed = 7;
  const all = list.flatMap((s) => s.chunks), rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let e = 0; e < epochs; e++) {
    all.sort(() => rnd() - 0.5);
    for (const c of all) {
      const guess = solve(c, W, (n, f) => (n.f0 && n.f0 !== f ? -0.6 : 0)), d = new Map();
      traits(c, guess, (i, k) => d.set(i, (d.get(i) || 0) + k));
      const gold = solve(c, W, (n, f) => (n.f0 && n.f0 !== f ? 60 : 0));
      traits(c, gold, (i, k) => d.set(i, (d.get(i) || 0) - k));
      const step = lr / (1 + e * 0.5);
      for (const [i, v] of d) if (v) W[i] = Math.max(-6, Math.min(8, W[i] + step * Math.max(-2, Math.min(2, v))));
      for (let i = 0; i < SIZE; i++) { W[i] *= 0.9995; sum[i] += W[i]; }
      steps++;
    }
  }
  return sum.map((v) => v / steps);
}
const pc = ([a, b]) => `${(100 * a / b).toFixed(1)} % (${a}/${b})`;
if (process.argv[2] === 'écrire') {
  const W = train(sets), out = []; let p = 0;
  W.forEach((v, i) => { const q = Math.round(v * 10); if (q) { out.push(i - p, q); p = i; } });
  fs.writeFileSync(new URL('../js/finger-weights.js', import.meta.url), `// Fichier fabriqué par tools/train-fingers.mjs : [saut d'index, valeur × 10, …]\nexport const WEIGHTS = [${out}];\n`);
  console.log('réglages', out.length / 2, 'sur les mêmes morceaux', pc(score(sets, W)));
} else {
  const n = 5, k0 = process.argv[2] === undefined ? null : +process.argv[2];
  for (let k = 0; k < n; k++) { if (k0 !== null && k !== k0) continue; const out = sets.filter((_, i) => i % n === k); console.log(`lot ${k}`, pc(score(out, null)), '→', pc(score(out, train(sets.filter((_, i) => i % n !== k)))), out.map((s) => s.id).join(' ')); }
}
