// Règle l'importance des règles de doigté (P, dans js/fingers.js) sur des doigtés imprimés, sur les doigtés d'école,
// et sur la gêne mesurée dans des extraits du catalogue. Descente réglage par réglage, sur quatre fils.
// Usage : node tools/train-fingers.mjs <doigtés.json> [secondes]   → affiche les nouveaux réglages, à recopier dans P
// doigtés.json : [{ id, spq, notes: [[temps, durée, touche, main, doigt ou 0], …] }], tiré des éditions du Mutopia Project,
// dont la méthode de Muzio Clementi (1801), gravée par Javier Ruiz-Alma.
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { groupsOf, solve, P, SPAN, isBlack } from '../js/fingers.js';
import { CATALOG } from '../js/catalog.js';
import { decode } from '../js/catalog-format.js';
import { buildSong } from '../js/song.js';

const HANDS = [['R', 1], ['L', -1]];
const toNotes = (list, spq) => list.map(([beat, dur, midi, hand, f0]) => ({ beat, midi, hand, f0, t: beat * spq, end: (beat + dur) * spq }));

// doigtés d'école : arpèges, accords et leurs renversements, basse d'Alberti, cinq doigts, débuts connus
function school() {
  const out = [];
  const line = (ms, f, h, step = 0.25) => out.push(ms.map((m, i) => [i * step, step * 0.95, m, h, +f[i]]));
  const chord = (list, h) => out.push(list.flatMap(([ms, f], i) => ms.map((m, k) => [i, 0.95, m, h, +f[k]])));
  const back = (a) => [...a, ...[...a].reverse().slice(1)], both = (f) => f + [...f].reverse().slice(1).join('');
  for (let k = -5; k < 7; k++) for (const third of [4, 3]) {
    const T = [0, third, 7], r = 60 + k, l = 48 + k;
    const inv = (b, n) => { const a = [...T.map((x) => b + x), ...T.map((x) => b + 12 + x), ...T.map((x) => b + 24 + x)]; return a.slice(n, n + 7); };
    if (!isBlack(r)) {
      line(back(inv(r, 0)), both('1231235'), 'R'); line(back(inv(l - 12, 0)), both(isBlack(l + third) && third === 4 ? '5321321' : '5421421'), 'L');
      if (!isBlack(r + third)) { line(back(inv(r, 1)), both('1241245'), 'R'); line(back(inv(l - 12, 1)), both('5421421'), 'L'); }
      line(back(inv(r, 2)), both('1241245'), 'R'); line(back(inv(l - 12, 2)), both('5321321'), 'L');
    }
    const block = (b, n) => inv(b, n).slice(0, 3), four = (b, n) => inv(b, n).slice(0, 4);
    chord([[block(r, 0), '135'], [block(r, 1), '125'], [block(r, 2), '135'], [block(r, 1), '125'], [block(r, 0), '135']], 'R');
    chord([[block(l, 0), '531'], [block(l, 1), '531'], [block(l, 2), '521'], [block(l, 1), '531'], [block(l, 0), '531']], 'L');
    chord([[four(r, 0), '1235'], [four(r, 1), '1245'], [four(r, 2), '1245'], [four(r, 0), '1235']], 'R');
    chord([[four(l - 12, 0), '5421'], [four(l - 12, 1), '5421'], [four(l - 12, 2), '5321'], [four(l - 12, 0), '5421']], 'L');
    const five = [0, 2, third, 5, 7];
    line(back(five.map((x) => r + x)), '123454321', 'R'); line(back(five.map((x) => l + x)), '543212345', 'L');
    const al = [l, l + 7, l + third, l + 7]; line([...al, ...al, ...al, ...al], '5131'.repeat(4), 'L');
    line([l, l + 7, l + 12, l + 7, l, l + 7, l + 12, l + 7], '52125212', 'L'); // basse, quinte, octave
    chord([[[l, l + 7], '51'], [[l + third, l + 7], '31'], [[l, l + 7], '51']], 'L');
  }
  const known = (h, ...ns) => { for (let k = 0; k < 3; k++) out.push(ns.map(([b, d, m, f]) => [b, d, m, h, f])); };
  known('R', ...[76, 75, 76, 75, 76, 71, 74, 72, 69].map((m, i) => [i * 0.5, 0.48, m, [5, 4, 5, 4, 5, 2, 4, 3, 1][i]])); // Élise
  known('R', [0, 1, 74, 5], ...[67, 69, 71, 72].map((m, i) => [1 + i * 0.5, 0.48, m, i + 1]), [3, 1, 74, 5], [4, 1, 67, 1], [5, 1, 67, 1]); // Menuet en sol
  // une basse loin sous l'accord : le petit doigt
  for (const [b, c] of [[43, [59, 62, 66]], [38, [57, 61, 66]], [45, [60, 64, 69]], [36, [55, 60, 64]], [41, [57, 60, 65]]]) known('L', [0, 1, b, 5], ...c.map((m) => [1, 1, m, 0]), [3, 1, b, 5], ...c.map((m) => [4, 1, m, 0]));
  return out;
}

if (!isMainThread) {
  const cut = (notes, w, out) => { for (const [h, side] of HANDS) { const g = groupsOf(notes.filter((n) => n.hand === h), side); for (let i = 0; i < g.length; i += 24) { const c = g.slice(Math.max(0, i - 4), i + 28); if (c.some((x) => x.play.some((n) => n.f0))) out.push([c, w]); } } };
  const books = [], lessons = [], extracts = [];
  // la méthode de Clementi compte plus de la moitié des doigtés : on la pèse moins
  for (const p of JSON.parse(fs.readFileSync(workerData.file))) cut(toNotes(p.notes, p.spq), p.id.startsWith('Clementi') ? 0.45 : 1, books);
  for (const l of school()) cut(toNotes(l, 0.6), 1, lessons);
  CATALOG.forEach((p, q) => {
    const s = buildSong(decode(JSON.parse(fs.readFileSync(new URL(`../assets/pieces/${p.id}.json`, import.meta.url)))), { level: ['full', 'medium', 'easy'][q % 3] });
    for (const n of s.notes) n.key = s.measures[n.m]?.fifths || 0;
    for (const [h, side] of HANDS) { const g = groupsOf(s.notes.filter((n) => n.hand === h), side); for (const at of [0.1, 0.5, 0.8]) extracts.push(g.slice(Math.floor(g.length * at), Math.floor(g.length * at) + 30)); }
  });
  const sample = books.filter((_, i) => i % 3 === 0); // un tiers pour régler, le reste pour vérifier
  const rate = (list) => { let ok = 0, n = 0; for (const [c, w] of list) solve(c).forEach((f, i) => c[i].play.forEach((x, k) => { if (x.f0 && c[i].own[k]) { n += w; if (x.f0 === f[k]) ok += w; } })); return ok / n; };
  const strain = () => {
    let bad = 0, n = 0;
    for (const g of extracts) { const path = solve(g); g.forEach((x, i) => {
      const f = path[i]; n += x.notes.length;
      for (let k = 1; k < f.length; k++) { const d = x.ks[k] - x.ks[k - 1], S = SPAN[f[k - 1] * 10 + f[k]]; if (d > S[5]) bad += 3; else if (d > S[4]) bad += f[k - 1] === 1 ? 0.2 : 0.6; }
      const o = g[i - 1]; if (!o || x.one < 0 || o.one < 0) return;
      const a = path[i - 1][o.one], b = f[x.one], d = x.ks[x.one] - o.ks[o.one], gap = x.t - o.t, dd = b > a ? d : -d; if (!d) return;
      if (a === b) { if (Math.abs(d) <= 12) bad += gap < 0.3 ? 1.5 : gap < 0.7 ? 0.5 : 0; }
      else if (a !== 1 && b !== 1 && dd < 0) bad += gap < 0.35 ? 1.5 : gap < 1 ? 0.7 : 0.2;
      else if (gap < 0.35 && Math.abs(d) <= 12) { const S = SPAN[Math.min(a, b) * 10 + Math.max(a, b)]; if (dd > S[5] + 1 || dd < S[0]) bad += 1; }
      if (gap < 0.35 && b === 1 && a > 1 && d > 0 && isBlack(x.play[x.one].midi)) bad += 0.5;
    }); }
    return bad / n;
  };
  parentPort.on('message', ({ id, set, check }) => {
    Object.assign(P, set); const a = rate(check ? books.filter((_, i) => i % 3) : sample), b = rate(lessons), c = strain();
    parentPort.postMessage({ id, v: a + 0.3 * b - c, text: `livres ${(100 * a).toFixed(1)} %, école ${(100 * b).toFixed(1)} %, gêne ${(100 * c).toFixed(2)}` });
  });
} else {
  const [, , file, secs = 50] = process.argv, team = Array.from({ length: 4 }, () => new Worker(new URL(import.meta.url), { workerData: { file } })), wait = new Map(), queue = []; let id = 0;
  const pump = () => { for (const w of team) if (!w.busy && queue.length) { w.busy = true; w.postMessage(queue.shift()); } };
  team.forEach((w) => w.on('message', (m) => { wait.get(m.id)(m); w.busy = false; pump(); }));
  const test = (set, check) => new Promise((ok) => { wait.set(++id, ok); queue.push({ id, set, check }); pump(); });
  // bornes : un réglage ne doit pas quitter ce qui a un sens pour une main
  const LIMITS = { pass2: [2, 4], pass3: [1.5, 4], pass4: [2, 6], pass5: [8, 14], passNear: [0.3, 1.5], passFar: [0.8, 2.5], passBlack: [2, 5], passBoth: [1, 3], passOver: [0.2, 1.2], arp: [0.5, 1], black1: [1, 2.6], chord1: [0.5, 1.5], lift: [0.6, 0.95], legato: [0.4, 0.9], outer: [0.5, 6], cross: [1.5, 6], zig: [0.5, 4], weak4: [0.1, 0.5], weak5: [0.05, 0.4], same: [1, 6], twice: [0.8, 3], back: [0.8, 3], ease: [0.03, 0.2] };
  let best = { ...P }, top = await test(best), scale = 0.4; const start = Date.now(), keys = Object.keys(P).filter((k) => k !== 'school' && k !== 'floor'), late = () => Date.now() - start > secs * 1000;
  console.log('départ :', top.text);
  while (!late() && scale > 0.05) {
    let moved = false;
    for (let i = 0; i < keys.length && !late(); i += 2) {
      const tries = keys.slice(i, i + 2).flatMap((k) => [1 + scale, 1 / (1 + scale)].map((m) => { const [lo, hi] = LIMITS[k] || [0, 20]; return { ...best, [k]: +Math.max(lo, Math.min(hi, best[k] * m)).toFixed(3) }; }));
      const got = await Promise.all(tries.map((t) => test(t))), w = got.reduce((a, r, n) => (r.v > got[a].v ? n : a), 0);
      if (got[w].v > top.v + 0.0002) { best = tries[w]; top = got[w]; moved = true; }
    }
    if (!moved) scale *= 0.6;
  }
  console.log('arrivée :', top.text, '\nsur les deux tiers jamais vus :', (await test(best, true)).text, '\n' + JSON.stringify(best));
  team.forEach((w) => w.terminate());
}
