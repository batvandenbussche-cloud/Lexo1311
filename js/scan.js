// Lit une partition imprimée, photographiée ou en PDF. Le réseau (assets/scan) montre où sont les signes et ce qu'ils sont ;
// ici on les relit comme un musicien : les portées, les mesures, le rythme de chaque main, les altérations, les liaisons.
import { unroll } from './musicxml.js';

const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const DUR = { breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125 };
const ALTER = { flat: -1, sharp: 1, natural: 0, dsharp: 2, dflat: -2, natsharp: 1, natflat: -1 };
// la note de la ligne du milieu, comptée en degrés (do central = 28)
const CLEF = { G2: 34, F4: 22, C3: 28, C4: 26, C1: 32, C2: 30, C5: 24, F3: 24, F5: 20, G1: 36 }, SHIFT = { '8a': 7, '8b': -7, '15a': 14, '15b': -14 };
const LETTER = 'CDEFGAB', SEMI = [0, 2, 4, 5, 7, 9, 11], SHARPS = [3, 0, 4, 1, 5, 2, 6];
const EPS = 0.004, same = (a, b) => Math.abs(a - b) < EPS;

// --- les portées ---
// Chaque barre de mesure mesure exactement une portée : leur suite, de gauche à droite, donne la ligne du milieu, même sur une page qui gondole
function rowsOf(objs) {
  const bars = objs.filter((o) => o.c.startsWith('barLine') && o.p > 0.3).sort((a, b) => a.x - b.x), sp = mid(bars.map((b) => b.h / 4)), rows = [];
  for (const b of bars) {
    if (Math.abs(b.h / 4 / sp - 1) > 0.35) continue;
    let best = null, gap = 2.4 * sp;
    for (const r of rows) { const l = r.pts[r.pts.length - 1], k = r.pts.length > 1 ? r.pts[r.pts.length - 2] : null, slope = k && l[0] - k[0] > 4 * sp ? Math.max(-0.08, Math.min(0.08, (l[1] - k[1]) / (l[0] - k[0]))) : 0, d = Math.abs(l[1] + slope * (b.x - l[0]) - b.y); if (d < gap) { gap = d; best = r; } }
    if (best) best.pts.push([b.x, b.y, 3]); else rows.push({ pts: [[b.x, b.y, 3]] });
  }
  const good = rows.filter((r) => r.pts[r.pts.length - 1][0] - r.pts[0][0] > 8 * sp);
  const notes = objs.filter((o) => o.c.startsWith('note_') && o.p > 0.4 && Math.abs(o.pos) < 12);
  const clefs = objs.filter((o) => o.c.startsWith('clef_') && o.p > 0.4);
  for (const r of good) {
    r.sp = Math.max(0.85 * sp, Math.min(1.15 * sp, mid(bars.filter((b) => r.pts.some((p) => p[0] === b.x && p[1] === b.y)).map((b) => b.h / 4)) || sp)); r.x0 = r.pts[0][0]; const c0 = clefs.filter((c) => c.x < r.x0 && Math.abs(c.y - r.pts[0][1]) < 2.2 * sp); if (c0.length) r.x0 = Math.min(...c0.map((c) => c.x)) - 2 * sp; r.x1 = r.pts[r.pts.length - 1][0];
    const base = r.pts.slice(), line = (x) => { let i = 1; while (i < base.length - 1 && base[i][0] < x) i++; const [a, b] = [base[i - 1], base[i]]; return a[1] + (b[1] - a[1]) * Math.max(-0.2, Math.min(1.2, (x - a[0]) / (b[0] - a[0] || 1))); };
    // chaque note dit aussi où est le milieu : on s'en sert entre deux barres
    for (const n of notes) { const y = n.y + n.pos * r.sp / 2; if (Math.abs(y - line(n.x)) < 0.9 * sp) r.pts.push([n.x, y, 1]); }
    r.line = (x) => {
      let w = 0, sx = 0, sy = 0, xx = 0, xy = 0;
      for (const [px, py, k] of r.pts) { const d = (px - x) / (9 * sp), g = k * Math.exp(-d * d); w += g; sx += g * (px - x); sy += g * py; xx += g * (px - x) ** 2; xy += g * (px - x) * py; }
      const det = w * xx - sx * sx; return w < 1e-6 ? line(x) : det > w * w * sp * sp ? (sy * xx - sx * xy) / det : sy / w;
    };
  }
  return { sp, rows: good.sort((a, b) => a.line((a.x0 + a.x1) / 2) - b.line((b.x0 + b.x1) / 2)) };
}
// les portées jouées ensemble : une accolade les réunit, ou leurs barres tombent aux mêmes endroits
function systemsOf(rows, objs, sp) {
  const out = [], used = new Set(), at = (r, x) => r.line(Math.max(r.x0, Math.min(r.x1, x)));
  for (const b of objs.filter((o) => o.c === 'grpSym_brace' && o.p > 0.3).sort((a, b) => a.y - b.y)) {
    const inside = rows.filter((r) => !used.has(r) && b.x < r.x0 + 6 * sp && Math.abs(b.x - r.x0) < 12 * sp && Math.abs(at(r, b.x) - b.y) < b.h / 2 + sp);
    if (inside.length > 1) { inside.forEach((r) => used.add(r)); out.push(inside); }
  }
  const alike = (a, b) => { const A = a.bars, B = b.bars; return A.length > 1 && B.length > 1 && A.filter((x) => B.some((y) => Math.abs(x - y) < 1.2 * sp)).length >= 0.7 * Math.max(A.length, B.length); };
  for (const r of rows) r.bars = r.pts.filter((p) => p[2] === 3).map((p) => p[0]);
  const braced = out.length > 0, reach = braced ? Math.max(...out.map((s) => at(s[1], s[0].x0) - at(s[0], s[0].x0))) * 1.35 : 26 * sp;
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i], b = rows[i + 1]; if (used.has(a)) continue;
    const c = rows[i + 2]; if (b && c && !used.has(b) && !used.has(c) && alike(a, b) && alike(b, c) && at(c, b.x0) - at(b, b.x0) < 1.02 * (at(b, a.x0) - at(a, a.x0)) && at(c, b.x0) - at(b, b.x0) < reach) continue; // chant, puis piano
    if (b && !used.has(b) && alike(a, b) && at(b, a.x0) - at(a, a.x0) < reach) { used.add(a); used.add(b); out.push([a, b]); i++; } else if (!braced) { used.add(a); out.push([a]); }
  }
  return out.sort((a, b) => at(a[0], a[0].x0) - at(b[0], b[0].x0));
}

// --- le rythme d'une mesure ---
// Une note commence toujours quand une autre finit, sur la même portée : de colonne en colonne, cela donne l'instant de chacune.
// Rend le temps de chaque colonne, et ce qui cloche
function sweep(all, L) {
  const cols = all.map((c) => ({ ev: c.ev.filter((e) => e.dur > 0) })).filter((c) => c.ev.length); for (const c of cols) c.rows = [...new Set(c.ev.map((e) => e.row))];
  const live = new Map(); let t = 0, bad = 0, k0 = 0;
  const times = cols.map((c, k) => {
    if (k) {
      const ends = c.rows.map((r) => (live.get(r) || []).filter((e) => e > t + EPS)), all = ends.filter((l) => l.length), first = c.rows.length - all.length;
      let next = null;
      if (all.length) { const cand = [...new Set(all.flat())].sort((a, b) => a - b); next = cand.find((x) => all.every((l) => l.some((e) => same(e, x)))); if (next === undefined) { next = cand[0]; bad += 1; } }
      else { const any = [...live.values()].flat().filter((e) => e > t + EPS).sort((a, b) => a - b); next = any.length ? any[0] : t + 0.25; bad += 0.7; }
      // une portée qui n'attendait plus rien, et qui repart : une voix muette, ou une durée fausse
      if (first && all.length) for (const r of c.rows) if (!(live.get(r) || []).some((e) => e > t + EPS) && live.has(r)) bad += 0.6;
      t = next;
    }
    for (const r of c.rows) {
      const l = (live.get(r) || []).filter((e) => e > t + EPS), here = (live.get(r) || []).filter((e) => same(e, t)).length, n = c.ev.filter((e) => e.row === r).length;
      if (k && !here) bad += 0.5;
      live.set(r, l.concat(c.ev.filter((e) => e.row === r).map((e) => t + e.dur)));
    }
    return t;
  });
  const ends = [...live.values()].map((l) => Math.max(...l)), top = ends.length ? Math.max(...ends) : 0;
  for (const e of ends) if (!same(e, L)) bad += 1 + Math.min(1, Math.abs(e - L) / L);
  const at = all.map((c) => { const v = times[Math.min(k0, times.length - 1)] ?? 0; if (c.ev.some((e) => e.dur > 0)) k0++; return v; });
  return { at, bad, top, even: ends.every((e) => same(e, top)) };
}
// ce qu'on a pu mal lire : un point, un crochet, un triolet dont le 3 n'est pas écrit. On essaie, du plus probable au moins probable
function solve(cols, L, hint) {
  const ev = cols.flatMap((c) => c.ev), base = ev.map((e) => e.dur), set = (f) => ev.forEach((e, i) => { e.dur = f(e, i); });
  const run = () => sweep(cols, L); let best = { ...run(), cost: 0, durs: base.slice() };
  if (best.bad < EPS) return best;
  const tries = [], groups = new Map(); ev.forEach((e, i) => { if (e.beam) { if (!groups.has(e.beam)) groups.set(e.beam, []); groups.get(e.beam).push(i); } });
  // une barre mal vue : trois durées égales qui se suivent peuvent aussi être un triolet
  for (const r of new Set(ev.map((e) => e.row))) { const l = ev.map((e, i) => [e, i]).filter(([e]) => e.row === r && !e.whole); for (let i = 0; i + 3 <= l.length; i++) { const t = l.slice(i, i + 3); if (t.every(([e, k]) => same(base[k], base[t[0][1]])) && t.some(([e]) => !e.beam) && base[t[0][1]] <= 1) tries.push({ ids: t.map((x) => x[1]), k: 2 / 3, cost: hint.triplets ? 0.35 : 0.6 }); } }
  // toute une main en triolets, sans que rien ne l'écrive : on n'écrit le 3 qu'au début
  for (const r of new Set(ev.map((e) => e.row))) for (const d of [0.5, 0.25]) { const l = ev.map((e, i) => i).filter((i) => ev[i].row === r && !ev[i].whole && same(base[i], d)); if (l.length > 5 && l.length % 3 === 0) tries.push({ ids: l, k: 2 / 3, cost: hint.triplets ? 0.3 : 0.55 }); }
  const three = [];
  for (const [b, ids] of groups) {
    const n = ids.length, even = ids.every((i) => same(base[i], base[ids[0]])), marked = b.three ? 0 : 0.35;
    if (n === 3 || n === 6 || n === 9 || n === 12 || (n === 2 && b.three)) { three.push(ids); tries.push({ ids, k: 2 / 3, cost: 0.15 + marked }); }
    else if (n > 3 && even) for (let a = 0; a + 3 <= n; a += 3) tries.push({ ids: ids.slice(a, a + 3), k: 2 / 3, cost: 0.4 + marked });
    if (n === 5 || n === 10) tries.push({ ids, k: 4 / 5, cost: 0.4 }); if (n === 7) tries.push({ ids, k: 4 / 7, cost: 0.4 }, { ids, k: 6 / 7, cost: 0.7 });
    if (n === 4 && b.three) tries.push({ ids, k: 2 / 3, cost: 0.4 });
    if (n > 2) { tries.push({ ids, k: 0.5, cost: 0.9 }); tries.push({ ids, k: 2, cost: 0.9 }); }
  }
  for (const r of new Set(ev.map((e) => e.row))) { const all = three.filter((ids) => ev[ids[0]].row === r); if (all.length > 1) tries.push({ ids: all.flat(), k: 2 / 3, cost: 0.2 + (hint.triplets ? 0 : 0.2) }); }
  if (three.length > 1) tries.push({ ids: three.flat(), k: 2 / 3, cost: 0.25 + (hint.triplets ? 0 : 0.2) });
  ev.forEach((e, i) => {
    if (e.whole) return; if (e.rest) tries.push({ ids: [i], k: 0, cost: 0.75 }); // un silence qui n'en est pas un
    if (e.dotted) tries.push({ ids: [i], k: 2 / 3, cost: 0.6 }); else tries.push({ ids: [i], k: 1.5, cost: 0.5 });
    tries.push({ ids: [i], k: 0.5, cost: e.rest ? 0.7 : 0.8 }, { ids: [i], k: 2, cost: e.rest ? 0.7 : 0.8 });
    if (!e.beam) tries.push({ ids: [i], k: 2 / 3, cost: 0.9 });
  });
  const go = (a, durs, spent) => { set((e, i) => durs[i]); for (const i of a.ids) ev[i].dur *= a.k; const r = run(), cost = spent + a.cost; if (r.bad + cost * 0.55 < best.bad + best.cost * 0.55 - 1e-6) best = { ...r, cost, durs: ev.map((e) => e.dur) }; return { r, cost, durs: ev.map((e) => e.dur) }; };
  let front = [{ durs: base, cost: 0, bad: best.bad }];
  for (let depth = 0; depth < 4 && best.bad > EPS; depth++) {
    const next = []; for (const f of front) for (const a of tries) { const g = go(a, f.durs, f.cost); if (g.r.bad < f.bad - EPS) next.push({ durs: g.durs, cost: g.cost, bad: g.r.bad }); }
    front = next.sort((a, b) => a.bad + a.cost * 0.55 - b.bad - b.cost * 0.55).slice(0, 6); if (!front.length) break;
  }
  set((e, i) => best.durs[i]); return best;
}

// deux voix sur une portée se gravent parfois l'une à côté de l'autre pour ne pas se toucher : elles partent pourtant ensemble
function settle(cols, L, hint, nw) {
  let r = solve(cols, L, hint), score = r.bad + r.cost * 0.55, out = { r, cols }; if (r.bad < EPS && r.cost < 0.6) return out;
  const last = cols.flatMap((c) => c.ev.map((e) => e.dur));
  for (let k = 0; k + 1 < cols.length; k++) {
    const A = cols[k], B = cols[k + 1]; if (Math.min(...A.all.flatMap((a) => B.all.map((b) => Math.abs(a.x - b.x)))) > 1.6 * nw) continue;
    for (const e of cols.flatMap((c) => c.ev)) if (!e.whole) e.dur = e.first;
    const both = [...cols.slice(0, k), { ...A, all: A.all.concat(B.all), ev: A.ev.concat(B.ev), rows: [...new Set(A.rows.concat(B.rows))] }, ...cols.slice(k + 2)], q = solve(both, L, hint), s = q.bad + q.cost * 0.55 + 0.2;
    if (s < score - 1e-6) { score = s; q.cost += 0.35; out = { r: q, cols: both, durs: both.flatMap((c) => c.ev.map((e) => e.dur)) }; }
  }
  if (out.durs) out.cols.flatMap((c) => c.ev).forEach((e, i) => { e.dur = out.durs[i]; }); else cols.flatMap((c) => c.ev).forEach((e, i) => { e.dur = last[i]; });
  return out;
}

// --- toute la partition ---
// pages : pour chacune, les signes vus { c : nom, p, x, y, w, h, pos : place sur la portée, stem, voice, grace }
export function read(pages) {
  const ms = [], doubt = [], state = { clef: [], key: 0, ts: null, triplets: false }; let open = [];
  for (const objs of pages) {
    const { sp, rows } = rowsOf(objs); if (!rows.length) continue;
    const of = (s) => objs.filter((o) => o.c.startsWith(s) && o.p > 0.25), sys = systemsOf(rows, objs, sp), all = rows /* la ligne de chant garde ses notes pour elle */, end = mid(rows.map((r) => r.x1)), heads = of('note_').filter((n) => n.p > 0.3), nw = mid(heads.map((n) => n.w)) || 1.3 * sp, na = mid(heads.map((n) => Math.sqrt(n.w * n.h)));
    // une barre finale mal vue : la portée va quand même aussi loin que sa voisine, et que les autres lignes de la page
    for (const S of sys) { const x0 = Math.min(...S.map((r) => r.x0)); let x1 = Math.max(...S.map((r) => r.x1)); if (x1 < end - 5 * sp && heads.some((n) => n.x > x1 + 2 * sp && n.x < end && S.some((r) => Math.abs(r.line(n.x) - n.y - n.pos * sp / 2) < 0.6 * sp))) x1 = end; for (const r of S) { r.x0 = x0; r.x1 = x1; } }
    // chaque signe rejoint sa portée ; pour une note, la place que lui donne le réseau dit de quelle portée elle parle
    const near = (x, y) => { let b = null, g = 1e9; for (const r of all) if (x > r.x0 - 3 * sp && x < r.x1 + 3 * sp) { const d = Math.abs(r.line(x) - y); if (d < g) { g = d; b = r; } } return b; };
    // un signe d'octave entre deux lignes de musique est presque toujours pour celle du dessous
    const over = (x, y) => { const r = near(x, y); if (!r || y < r.line(x)) return r; const k = sys.findIndex((S) => S.includes(r)), T = sys[k + 1]; if (!T || r !== sys[k][sys[k].length - 1]) return r; const d = T[0].line(x) - 2 * sp - y, e = y - r.line(x) - 2 * sp; return d > 0 && d < 14 * sp && e > 0.5 * d ? T[0] : r; };
    const says = (n, far) => { let b = null, g = far * sp; for (const r of all) if (n.x > r.x0 - 2 * sp && n.x < r.x1 + 2 * sp) { const d = Math.abs(r.line(n.x) - n.y - n.pos * r.sp / 2); if (d < g) { g = d; b = r; } } return b; };
    for (const r of all) { r.notes = []; r.rests = []; r.clefs = []; r.keys = []; r.times = []; }
    for (const n of heads) {
      if (n.grace || Math.sqrt(n.w * n.h) < 0.86 * na) continue; // les petites notes d'ornement
      const b = says(n, 1.4), r = b || near(n.x, n.y); if (!r) continue;
      const place = 2 * (r.line(n.x) - n.y) / r.sp, pos = b && Math.abs(place - n.pos) < (Math.abs(n.pos) > 10 ? 1.3 : 0.8) ? n.pos : Math.round(place); if (Math.abs(pos) > 24) continue;
      r.notes.push({ x: n.x, y: n.y, w: n.w, pos, dur: DUR[n.c.slice(5)] || 1, stem: n.stem, voice: n.voice, p: n.p * (n.q ?? 1), row: r });
    }
    // la vaguelette d'un arpège ressemble à un soupir : plus haute, ou plus mince, et collée à un accord
    const wave = (o) => o.c === 'rest_quarter' && (o.h > 3.9 * sp || (o.w < 0.9 * sp && heads.filter((n) => n.x > o.x && n.x - o.x < 3.2 * sp && Math.abs(n.y - o.y) < o.h / 2 + sp).length > 1));
    for (const o of of('rest_').concat(of('mRest'))) { if (wave(o)) continue; const r = says(o, 2) || near(o.x, o.y); if (r && Math.abs(r.line(o.x) - o.y) < 9 * sp) r.rests.push({ x: o.x, y: o.y, w: o.w, dur: DUR[o.c.slice(5)] || 4, whole: o.c === 'mRest_measure' || o.c === 'rest_whole', rest: true, row: r }); }
    for (const [s, k] of [['clef_', 'clefs'], ['keySig_', 'keys'], ['meterSig_', 'times']]) for (const o of of(s)) { const r = near(o.x, o.y); if (r && Math.abs(r.line(o.x) - o.y) < 3 * sp) r[k].push(o); }
    // les points : à droite d'une note ou d'un silence, à la même hauteur
    for (const d of of('dots_')) {
      const r = near(d.x, d.y); if (!r) continue; let b = null, g = 1e9;
      for (const n of all.flatMap((q) => q.notes.concat(q.rests))) { const dx = d.x - n.x - n.w / 2, dy = Math.abs(d.y - n.y); if (dx < -0.2 * sp || dx > 2.2 * sp || dy > (n.rest ? 1.6 : 0.85) * sp) continue; const v = dx + dy; if (v < g) { g = v; b = n; } }
      if (b) { b.dots = Math.max(b.dots || 0, +d.c.slice(5) || 1); b.dotAt = [d.x, d.y]; }
    }
    // une armure se lit sur toutes les portées : un dièse seul devant la première note n'en est pas une
    const lone = []; for (const S of sys) if (S.length > 1) for (const r of S) r.keys = r.keys.filter((o) => { if (!/^keySig_1[sf]$/.test(o.c) || S.some((q) => q !== r && q.keys.some((k) => Math.abs(k.x - o.x) < 4 * sp))) return true; const f = o.c.endsWith('f'), y = o.y + (f ? o.h * 0.22 : 0); if (!r.notes.some((n) => n.x - o.x > 0 && n.x - o.x < 4 * sp && Math.abs(n.y - y) < 0.6 * sp)) return true; lone.push({ ...o, c: f ? 'accid_flat' : 'accid_sharp' }); return false; });
    // les altérations : juste devant la note, à la même hauteur (le ventre du bémol est plus bas que son milieu)
    const notes = all.flatMap((r) => r.notes);
    for (const a of of('accid_').concat(lone).sort((p, q) => q.p * (q.q ?? 1) - p.p * (p.q ?? 1))) {
      const k = a.c.slice(6); if (!(k in ALTER) || (/^(sharp|natural)$/.test(k) && (a.h < 2 * sp || (k === 'sharp' && a.h > 3.4 * sp && a.w < 0.95 * sp))) || (k === 'dsharp' && !(a.q > 0.62))) continue; /* l'étoile de la pédale ressemble à un dièse */ const y = a.y + (k.endsWith('flat') ? a.h * 0.22 : 0); let b = null, g = 1e9;
      for (const n of notes) { const dx = n.x - n.w / 2 - a.x - a.w / 2, dy = Math.abs(n.y - y); if (dx < -0.4 * sp || dx > 4.5 * sp || dy > 0.75 * sp) continue; const v = dx * 0.35 + dy * 2.5; if (v < g) { g = v; b = n; } }
      if (b) b.acc ??= ALTER[k]; // deux signes vus au même endroit : le plus sûr
    }
    const beams = of('beam').concat(of('flag').filter((o) => o.w > 2.6 * sp)).map((o) => ({ ...o })), curves = of('curve').filter((c) => c.w > 0.7 * sp), triplet = of('tuplet_3').concat(of('tupletNum'));
    for (const b of beams) b.three = triplet.some((t) => Math.abs(t.x - b.x) < Math.max(1.2 * sp, b.w * 0.22) && Math.abs(t.y - b.y) < 6 * sp && t.w < b.w + 4 * sp && (t.c === 'tuplet_3' || t.w < 1.6 * sp));

    for (const S of sys) {
      const left = Math.min(...S.map((r) => r.x0)), right = Math.max(...S.map((r) => r.x1));
      // les barres, communes aux portées
      const marks = []; for (const o of of('barLine').sort((a, b) => a.x - b.x)) { const r = near(o.x, o.y); if (!S.includes(r) || Math.abs(r.line(o.x) - o.y) > 1.5 * sp) continue; const l = marks[marks.length - 1]; if (l && o.x - l.x < 2 * sp) { l.kinds.push(o.c.slice(8)); l.rows.add(r); l.x = Math.max(l.x, o.x); } else marks.push({ x: o.x, from: o.x, kinds: [o.c.slice(8)], rows: new Set([r]), p: o.p }); }
      const lines = marks.filter((m) => m.rows.size >= S.length / 2), inner = lines.filter((m) => m.x > left + 3 * sp), edge = [{ x: left, kinds: [], from: left }, ...inner];
      if (inner.length && right - inner[inner.length - 1].x > 6 * sp) edge.push({ x: right + 2 * sp, from: right + 2 * sp, kinds: [] });
      // au début de la ligne : clé, armure, chiffrage
      const firstNote = Math.min(...S.flatMap((r) => r.notes.concat(r.rests)).map((n) => n.x), right), vote = (list) => { const v = new Map(); for (const o of list) v.set(o.c, (v.get(o.c) || 0) + o.p * (o.q ?? 1)); return [...v].sort((a, b) => b[1] - a[1])[0]?.[0]; };
      S.forEach((r, i) => { r.clefs.sort((a, b) => a.x - b.x); const c = r.clefs.find((o) => o.x < Math.min(firstNote, left + 9 * sp)); if (c) state.clef[i] = clefOf(c.c); r.c0 = c; state.clef[i] ??= S.length > 1 && i === S.length - 1 ? 22 : 34; r.clef = state.clef[i]; });
      // l'armure est réécrite à chaque ligne : plus rien après la clé, c'est qu'il n'y en a plus
      if (ms.length && state.key && state.newKey === undefined && !S.some((r) => r.keys.length) && S.every((r) => r.c0) && firstNote - Math.max(...S.map((r) => r.c0.x + r.c0.w / 2)) < 3.2 * sp) { state.key = 0; state.newKey = 0; }
      const octaves = octavesOf(objs, S, sp, over);
      for (let k = 0; k + 1 < edge.length; k++) {
        const a = edge[k], z = edge[k + 1], within = (o) => o.x > a.x - 0.2 * sp && o.x < z.from + 0.2 * sp, keyed = S.flatMap((r) => r.keys).filter((o) => o.x > a.from - sp && o.x < z.from), timed = S.flatMap((r) => r.times).filter((o) => o.x > a.from - sp && o.x < z.from);
        const events = S.flatMap((r) => r.notes.concat(r.rests)).filter(within).sort((p, q) => p.x - q.x), end = z.kinds.length ? z.kinds : [];
        const starts = events.length ? events[0].x : z.from, headKey = vote(keyed.filter((o) => o.x < starts + sp)), headTime = vote(timed.filter((o) => o.x < starts + sp)), tailKey = vote(keyed.filter((o) => o.x >= starts + sp)), tailTime = vote(timed.filter((o) => o.x >= starts + sp));
        const m = { notes: [], len: 0 };
        if (headKey) { const f = fifths(headKey); if (f !== state.key || !ms.length) { state.key = f; m.key = f; } } else if (!ms.length) m.key = state.key;
        if (headTime && !headTime.endsWith('x')) { const [num, den] = headTime.slice(9).split('_').map(Number); if (!state.ts || state.ts.num !== num || state.ts.den !== den) { state.ts = { num, den }; m.ts = state.ts; } }
        if (!events.length) { // après la dernière barre, ou entre deux barres collées : rien à jouer
          if (ms.length) { if (a.kinds.includes('repeat_start') || z.kinds.includes('repeat_start')) state.forward = true; if (z.kinds.includes('repeat_end')) ms[ms.length - 1].backward = 2; }
          if (m.key !== undefined) state.newKey = m.key; if (m.ts) state.newTime = m.ts; continue;
        }
        if (state.newKey !== undefined) { m.key ??= state.newKey; state.newKey = undefined; } if (state.newTime) { m.ts ??= state.newTime; state.newTime = null; }
        if (a.kinds.includes('repeat_start') || state.forward) { m.forward = true; state.forward = false; }
        if (end.includes('repeat_end')) m.backward = 2; if (end.includes('repeat_start')) state.forward = true;
        let cols = columns(events, S, nw, sp, beams); const L = state.ts ? state.ts.num * 4 / state.ts.den : 0;
        for (const e of cols.flatMap((c) => c.ev)) if (e.whole) e.dur = L || 4;
        let r; ({ r, cols } = settle(cols, L || sweep(cols, 0).top, state, nw));
        // une levée, ou une dernière mesure incomplète : toutes les portées s'arrêtent ensemble, plus tôt
        if (r.bad > EPS) { const s0 = cols.flatMap((c) => c.ev).map((e) => e.dur); cols.flatMap((c) => c.ev).forEach((e) => { e.dur = e.first; }); const raw = sweep(cols, 1e9), short = sweep(cols, raw.top); if (raw.even && short.bad < EPS && (raw.top < L - EPS || r.cost > 0.5 || r.bad > 0.9)) r = { ...short, len: raw.top }; else cols.flatMap((c) => c.ev).forEach((e, i) => { e.dur = s0[i]; }); }
        else if (r.cost > 0.75) { const s0 = cols.flatMap((c) => c.ev).map((e) => e.dur); cols.flatMap((c) => c.ev).forEach((e) => { e.dur = e.first; }); const raw = sweep(cols, 1e9), short = sweep(cols, raw.top); if (raw.even && short.bad < EPS && raw.top < L - EPS && (!ms.length || m.forward || m.backward)) r = { ...short, len: raw.top }; else cols.flatMap((c) => c.ev).forEach((e, i) => { e.dur = s0[i]; }); }
        const top = Math.max(r.top, L ? 0 : r.top); m.len = r.len ?? (L && (r.bad < EPS || top < L + EPS) ? L : top || L || 4);
        m.sure = r.bad < EPS; if (!m.sure) doubt.push(ms.length + 1);
        if (cols.some((c) => c.ev.some((e) => e.beam && same(e.dur * 3, e.first * 2)))) state.triplets = true;
        // les hauteurs : clé en cours, armure, altérations de la mesure
        const kept = new Map(), sig = signature(state.key);
        cols.forEach((c, i) => {
          for (const e of c.ev) for (const n of e.notes || []) {
            const row = S.indexOf(n.row), clef = [...n.row.clefs].reverse().find((o) => o.x < n.x - 0.3 * sp && o !== n.row.c0), deg = (clef ? clefOf(clef.c) : n.row.clef) + n.pos, key = `${row}:${n.pos}`;
            n.carry = kept.has(key) ? kept.get(key) : sig[((deg % 7) + 7) % 7]; if (n.acc !== undefined) kept.set(key, n.acc);
            n.deg = deg + 7 * octaves(n); n.alter = n.acc ?? n.carry; Object.assign(n, { at: r.at[i], len: e.dur, staff: row, m: ms.length });
          }
        });
        for (const row of S) { const c = [...row.clefs].reverse().find((o) => o !== row.c0 && o.x < z.from + sp); if (c) row.next = clefOf(c.c); }
        m.notes = cols.flatMap((c) => c.ev.flatMap((e) => e.notes || [])); m.x = [a.x, z.from]; m.sys = S; m.cols = cols; m.bad = r.bad; m.at = r.at; ms.push(m);
        if (tailKey) { state.key = fifths(tailKey); state.newKey = state.key; } if (tailTime && !tailTime.endsWith('x')) { const [num, den] = tailTime.slice(9).split('_').map(Number); state.ts = { num, den }; state.newTime = state.ts; }
      }
      S.forEach((r, i) => { if (r.next !== undefined) state.clef[i] = r.next; });
      const mine = ms.filter((m) => m.sys === S); open = tie(mine, curves, open, sp, right, S);
      for (const o of of('ending_')) { const k = +o.c.slice(7), top = S[0].line(Math.max(left, Math.min(right, o.x))) - o.y; if (!k || top < 1.5 * sp || top > 14 * sp || near(o.x, o.y) !== S[0]) continue; const i = mine.findIndex((m) => o.x > m.x[0] - sp && o.x < m.x[1]); if (i >= 0) { mine[i].ending = [k]; if (k === 1) for (let j = i; j < mine.length && !mine[j].backward; j++) if (mine[j + 1]) mine[j + 1].ending = [1]; } }
    }
  }
  // une « 2 » juste après une reprise : la mesure d'avant était la « 1 », même si son crochet n'a pas été vu
  ms.forEach((m, i) => { const p = ms[i - 1]; if (m.ending?.includes(2) && !m.ending.includes(1) && p?.backward && !p.ending) p.ending = [1]; });
  return { ms, doubt };
}
const clefOf = (c) => { const [, k, o] = c.split('_'); return (CLEF[k] ?? 34) + (SHIFT[o] || 0); };
const fifths = (c) => { const k = c.slice(7), n = parseInt(k, 10) || 0; return k.endsWith('f') ? -n : n; };
const signature = (f) => { const s = Array(7).fill(0); for (let i = 0; i < Math.abs(f); i++) s[f > 0 ? SHARPS[i] : SHARPS[6 - i]] = Math.sign(f); return s; };

// ce qui se joue au même instant : d'abord les accords de chaque portée, puis ce qui tombe à la verticale d'une portée à l'autre
function columns(events, S, nw, sp, beams) {
  const apart = (A, B) => Math.min(...A.all.flatMap((a) => B.all.map((b) => Math.abs(a.x - b.x)))), full = events.filter((n) => n.whole && !events.some((o) => o !== n && o.row === n.row)), rest = events.filter((n) => !full.includes(n));
  let cols = [];
  S.forEach((row, ri) => {
    const l = []; for (const n of rest.filter((e) => e.row === row)) { const g = l[l.length - 1]; if (g && g.all.some((o) => Math.abs(o.x - n.x) < (o.rest || n.rest ? 0.85 : 0.5) * nw)) g.all.push(n); else l.push({ all: [n], rows: new Set([row]), k: {} }); }
    // dans un accord, deux notes voisines ne tiennent pas l'une sur l'autre : la gravure les met côte à côte
    for (let i = 1; i < l.length; i++) if (l[i - 1].all.some((o) => !o.rest && l[i].all.some((n) => !n.rest && Math.abs(n.x - o.x) < 1.14 * nw && (Math.abs(o.pos - n.pos) === 1 || (o.pos === n.pos && o.stem !== n.stem))))) { l[i - 1].all.push(...l[i].all); l.splice(i, 1); i--; }
    l.forEach((c, i) => { c.k[ri] = i; }); cols.push(...l);
  });
  const pairs = []; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const A = cols[i], B = cols[j]; if ([...A.rows].some((r) => B.rows.has(r))) continue; const d = apart(A, B); if (d < 0.55 * nw) pairs.push([d, A, B]); }
  const home = new Map(cols.map((c) => [c, c])), find = (c) => { while (home.get(c) !== c) c = home.get(c); return c; };
  for (const [, p, q] of pairs.sort((x, y) => x[0] - y[0])) {
    const A = find(p), B = find(q); if (A === B || [...A.rows].some((r) => B.rows.has(r))) continue;
    if (cols.some((c) => { if (find(c) !== c || c === A || c === B) return false; const s = Object.keys(c.k).map((r) => Math.sign(c.k[r] - (A.k[r] ?? B.k[r] ?? c.k[r]))).filter(Boolean); return s.length > 1 && s.some((v) => v !== s[0]); })) continue;
    A.all.push(...B.all); for (const r of B.rows) A.rows.add(r); Object.assign(A.k, B.k); home.set(B, A);
  }
  cols = cols.filter((c) => find(c) === c); for (const c of cols) c.x = mid(c.all.map((n) => n.x));
  cols.sort((p, q) => { for (const r in p.k) if (r in q.k) return p.k[r] - q.k[r]; return p.x - q.x; });
  if (!cols.length) cols.push({ x: full[0].x, all: [] }); cols[0].all.push(...full);
  for (const c of cols) {
    c.ev = [];
    for (const r of new Set(c.all.map((n) => n.row))) {
      const l = c.all.filter((n) => n.row === r), heads = l.filter((n) => !n.rest), groups = new Map();
      for (const n of l) if (n.rest) groups.set(`r${n.y}`, [n]);
      // un accord partage sa durée ; deux durées, ou deux hampes opposées, ce sont deux voix
      for (const n of heads) { // une même hampe : une seule durée, la mieux vue
        const mates = heads.filter((o) => o.voice === n.voice && !o.dots === !n.dots && o.dur <= 1 && n.dur <= 1 && (o.stem === n.stem || o.stem === '<na>' || n.stem === '<na>')); if (mates.some((o) => o.dur !== n.dur)) { const v = new Map(); for (const o of mates) v.set(o.dur, (v.get(o.dur) || 0) + o.p); const d = [...v].sort((a, b) => b[1] - a[1])[0][0]; for (const o of mates) o.dur = d; }
      }
      for (const n of heads) { const k = `${n.dur}${n.dots || 0}${n.dur >= 4 ? '' : heads.some((o) => o !== n && o.stem !== n.stem && o.stem !== 'both' && n.stem !== 'both' && o.voice !== n.voice) ? n.voice : ''}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
      for (const g of groups.values()) {
        const dots = Math.max(0, ...g.map((n) => n.dots || 0)), dur = g[0].dur * (2 - 0.5 ** dots), x = g[0].x, up = g[0].stem;
        const beam = !g[0].rest && g[0].dur < 1 ? beams.filter((b) => x > b.x - b.w / 2 - 1.1 * nw && x < b.x + b.w / 2 + 1.1 * nw && Math.min(...g.map((n) => Math.abs(n.y - b.y))) < 13 * sp && (up === 'up' ? b.y < g[0].y : up === 'down' ? b.y > g[0].y : true)).sort((p, q) => Math.abs(p.y - g[0].y) - Math.abs(q.y - g[0].y))[0] || null : null;
        c.ev.push({ row: r, dur, first: dur, dotted: dots > 0, notes: g[0].rest ? null : g, rest: !!g[0].rest, whole: g[0].whole && !events.some((o) => o !== g[0] && o.row === r), beam });
      }
    }
    c.rows = [...new Set(c.ev.map((e) => e.row))];
  }
  return cols;
}
// les liaisons de tenue : une courbe entre deux têtes voisines de même hauteur
function tie(ms, curves, open, sp, right, S) {
  const notes = ms.flatMap((m) => m.notes), cs = curves.filter((c) => S.some((r) => c.x > r.x0 - 3 * sp && c.x < r.x1 + 5 * sp && Math.abs(r.line(c.x) - c.y) < 14 * sp)), taken = new Set(), late = [];
  const first = ms.length ? Math.min(...notes.map((n) => n.x)) : 0;
  for (const o of open) { const n = notes.filter((x) => x.staff === o.staff && x.deg === o.deg && x.m === ms[0]?.notes[0]?.m && same(x.at, 0)).sort((a, b) => a.x - b.x)[0]; if (n && cs.some((c) => c.x + c.w / 2 < n.x + sp && c.x + c.w / 2 > n.x - 3.5 * sp && c.w < 9 * sp && Math.abs(c.y - n.y) < 2.4 * sp)) link(o, n); }
  const pairs = [];
  for (const c of cs) {
    const a = c.x - c.w / 2, z = c.x + c.w / 2, flat = (n) => Math.max(Math.abs(c.y - c.h / 2 - n.y), Math.abs(c.y + c.h / 2 - n.y)) < 1.7 * sp + 0.07 * c.w;
    for (const n of notes) {
      if (!flat(n)) continue; // un phrasé monte ou descend vers une autre note, une tenue reste collée à la sienne
      if (Math.abs(a - n.x) > 2.2 * sp || a < n.x - 0.8 * sp || Math.abs(c.y - n.y) > 2.6 * sp) continue;
      const later = notes.filter((o) => o.staff === n.staff && o.x > n.x + sp && o.pos === n.pos), next = later.find((o) => Math.abs(z - o.x) < 2.2 * sp && z < o.x + 0.8 * sp && follows(ms, n, o));
      if (next) pairs.push([Math.abs(c.y - n.y) + Math.abs(c.y - next.y) + Math.abs(a - n.x) * 0.3, c, n, next]);
      else if (!later.length && z > right - 1.5 * sp && c.w < 14 * sp && ms.length && n.m === ms[ms.length - 1].notes[0]?.m) late.push(n);
    }
  }
  for (const [, c, a, b] of pairs.sort((p, q) => p[0] - q[0])) if (!taken.has(c) && !a.to && !b.from) { taken.add(c); link(a, b); }
  return first ? late : [];
}
const link = (a, b) => { a.to = b; b.from = a; if (b.acc === undefined) b.alter = a.alter; };
// la deuxième commence quand la première finit
function follows(ms, a, b) { const base = ms[0].notes[0]?.m ?? 0; let t = a.at + a.len; for (let i = a.m; i < b.m; i++) { t -= ms.find((m) => m.notes.length && m.notes[0].m === i)?.len ?? 0; } return b.m - base >= 0 && Math.abs(t - b.at) < 0.02; }
// 8va : au-dessus ou au-dessous d'une portée, jusqu'au bout de son trait
function octavesOf(objs, S, sp, near) {
  const l = []; for (const o of objs) if (o.c.startsWith('octave_') && o.p > 0.3) {
    const r = near(o.x, o.y); if (!S.includes(r) || Math.abs(r.line(o.x) - o.y) > 16 * sp || o.x - o.w / 2 < r.x0 + 2 * sp) continue; const up = r.line(o.x) > o.y, k = o.c.slice(7), v = (k.startsWith('15') ? 2 : 1) * (k.endsWith('b') || (!k.endsWith('a') && !up) ? -1 : 1), from = o.x - o.w / 2;
    let to = o.x + o.w / 2; if (!o.whole && o.w < 5 * sp) { const e = objs.filter((q) => q.c.startsWith('spanEnd') && q.x > o.x + sp && Math.abs(q.y - o.y) < 2.5 * sp).sort((p, q) => p.x - q.x)[0]; to = e ? e.x : r.x1; }
    l.push({ r, v, from: from - 0.5 * sp, to: to + 0.5 * sp });
  }
  return (n) => l.find((o) => o.r === n.row && n.x > o.from && n.x < o.to)?.v || 0;
}

// --- un morceau pour l'app ---
export function toRaw({ ms }, { bpm = 90 } = {}) {
  const raw = { tracks: [], tempos: [{ beat: 0, spq: 60 / bpm }], timesigs: [], keysigs: [], pedals: [], bars: [] }, staves = Math.max(1, ...ms.map((m) => m.sys.length)); let beat = 0;
  const tracks = Array.from({ length: staves }, (_, i) => ({ name: staves > 1 ? (i ? 'Portée du bas' : 'Portée du haut') : 'Portée', ch: 0, notes: [] }));
  let ts = ms.find((m) => m.ts)?.ts || { num: 4, den: 4 }, key = 0; const said = { ts: '', key: null };
  for (const i of unroll(ms)) {
    const m = ms[i]; raw.bars.push(beat); if (m.ts) ts = m.ts; if (m.key !== undefined) key = m.key;
    if (said.ts !== `${ts.num}/${ts.den}`) { raw.timesigs.push({ beat, ...ts }); said.ts = `${ts.num}/${ts.den}`; } if (said.key !== key) { raw.keysigs.push({ beat, fifths: key }); said.key = key; }
    for (const n of m.notes) {
      const l = tracks[n.staff].notes, midi = midiOf(n), b = beat + n.at;
      if (n.from) { const p = [...l].reverse().find((x) => x.midi === midi && Math.abs(x.beat + x.dur - b) < 0.03); if (p) { p.dur = b + n.len - p.beat; continue; } }
      l.push({ beat: b, dur: n.len, midi, vel: 80, step: LETTER[((n.deg % 7) + 7) % 7], alter: n.alter, ch: 0 });
    }
    beat += m.len;
  }
  raw.tracks = tracks.filter((t) => t.notes.length); return raw;
}
export const midiOf = (n) => 12 * (Math.floor(n.deg / 7) + 1) + SEMI[((n.deg % 7) + 7) % 7] + n.alter;
