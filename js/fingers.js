// Doigtés proposés : le chemin le moins coûteux pour chaque main, en regardant trois frappes à la fois.
// Les règles sont celles qu'on apprend (écarts, passages du pouce, gammes, main qui se pose ailleurs pendant un silence) ;
// leur importance est réglée sur 22 800 doigtés imprimés de vraies méthodes et éditions (tools/train-fingers.mjs).
// La main gauche est traitée comme le miroir de la droite : « monter » veut dire aller vers le petit doigt.

// Écarts entre deux doigts, en demi-tons : [extrême, confortable, naturel, naturel, confortable, extrême]
export const SPAN = { 12: [-5, -3, 1, 5, 8, 10], 13: [-4, -2, 3, 7, 10, 12], 14: [-3, -1, 5, 9, 12, 14], 15: [-1, 1, 7, 10, 13, 15], 23: [1, 1, 1, 2, 3, 5], 24: [1, 1, 3, 4, 5, 7], 25: [2, 2, 5, 6, 8, 10], 34: [1, 1, 1, 2, 2, 4], 35: [1, 1, 3, 4, 5, 7], 45: [1, 1, 1, 2, 3, 5] };
export const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const REST = [0, 0, 2, 4, 5, 7]; // place des cinq doigts, main posée

const COMBOS = [[]];
for (let k = 1; k <= 5; k++) { const out = []; const go = (a, f) => { if (a.length === k) { out.push(a); return; } for (let x = f; x <= 5; x++) go([...a, x], x + 1); }; go([], 1); COMBOS.push(out); }

// Réglages de départ, ajustés sur les doigtés imprimés
export const P = {
  weak4: 0.2, weak5: 0.12, chordWeak: 0.54, black1: 2.6, black5: 0.94, chord1: 0.82, chord5: 0.18,
  wide1: 1.26, wide: 0.48, tight: 0.7, comf: 0.68, prac: 1.38, inner: 0.6, outer: 6, ease: 0.06,
  pass2: 2, pass3: 4, pass4: 6, pass5: 10, passNear: 1.5, passFar: 2.5, passBlack: 2.8, passBoth: 1.96, passOver: 1.2, arp: 1,
  same: 1.25, swap: 0.98, jump: 0.57, jumpSlow: 4.57, jumpFar: 1.08, jumpFarSlow: 0.07, cross: 2.94, lift: 0.6, legato: 0.46,
  back: 0.8, twice: 1.58, skip: 0.29, turnBack: 0.76, zig: 1.5, short: 0.63, shortDown: 0.36,
  keep: 0.09, slide: 1.14, slideChord: 1.57, far: 0.06, farFast: 0.68, again: 1.15, school: 3, floor: 0.21,
};
// écart d (toujours positif quand la main est à l'endroit) entre le doigt i et le doigt j, i < j
function stretch(i, j, d) {
  const [, , xr, yr, yc, yp] = SPAN[i * 10 + j], w = i === 1 ? P.wide1 : P.wide;
  let c = Math.abs(d - REST[j] + REST[i]) * P.ease;
  if (d < xr) c += (xr - d) * w * P.tight;
  if (d > yr) c += (d - yr) * w;
  if (d > yc) c += (d - yc) * P.comf;
  if (d > yp) c += (d - yp) * P.prac;
  return c;
}
// le pouce passe sous le doigt f, ou le doigt f par-dessus le pouce : d = distance, thumb = le pouce est sur une noire
function pass(f, d, thumb, other) {
  let c = (f === 2 ? P.pass2 : f === 3 ? P.pass3 : f === 4 ? P.pass4 : P.pass5) + (d <= 1 ? 0 : (Math.min(d, 5) - 1) * P.passNear + Math.max(0, d - 5) * P.passFar);
  if (thumb) c += other ? P.passBoth : P.passBlack; else if (other) c -= P.passOver;
  return Math.max(1, c);
}
// déplacer la main : ce qui compte est le temps qu'on a et le chemin à parcourir
const jump = (i, j, d, slow, lift) => P.jump + (P.jumpSlow * slow + Math.min(24, Math.abs(d - (REST[j] - REST[i]))) * (P.jumpFar + P.jumpFarSlow * slow)) * (1 - P.lift * lift);
// d'une touche à l'autre : doigt i puis doigt j, d = trajet (positif vers le petit doigt)
function step(i, j, d, ba, bb, slow, lift, arp) {
  if (i === j) return d === 0 ? 0 : jump(i, j, d, slow, lift) + (Math.abs(d) <= 7 ? P.same * (1 - lift) : 0);
  if (d === 0) return P.swap;
  const lo = Math.min(i, j), hi = i + j - lo, n = Math.abs(d), far = jump(i, j, d, slow, lift);
  if ((j > i) === (d > 0)) return Math.min(stretch(lo, hi, n), far);
  return lo === 1 ? Math.min(pass(hi, n, i === 1 ? ba : bb, i === 1 ? bb : ba) * (arp ? P.arp : 1), far) : far + P.cross * (1 - lift); // deux doigts longs ne se croisent pas
}

// dans un accord, au-delà de l'écart confortable, la main force : au-delà de l'extrême, elle ne peut plus
function reach(i, j, d) { const [, , , , yc, yp] = SPAN[i * 10 + j]; return d <= yc ? 0 : d <= yp ? (d - yc) * (i === 1 ? 0.5 : 1.5) : (yp - yc) * (i === 1 ? 0.5 : 1.5) + (d - yp) * 8; }
function shape(g, f) {
  const { ks, bl } = g, n = ks.length;
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (f[i] > 3) c += (f[i] === 4 ? P.weak4 : P.weak5) * (n === 1 ? 1 : P.chordWeak);
    if (f[i] === 1 && bl[i]) c += n === 1 ? P.black1 : P.chord1;
    if (f[i] === 5 && bl[i]) c += n === 1 ? P.black5 : P.chord5;
    if (i) c += stretch(f[i - 1], f[i], ks[i] - ks[i - 1]) * P.inner + reach(f[i - 1], f[i], ks[i] - ks[i - 1]);
  }
  if (n > 2) c += stretch(f[0], f[n - 1], ks[n - 1] - ks[0]) * P.outer + reach(f[0], f[n - 1], ks[n - 1] - ks[0]);
  return c;
}
// où se trouvent les cinq doigts quand certains sont posés
function places(ks, f) {
  const out = [0, 0, 0, 0, 0, 0], n = f.length;
  for (let x = 1; x <= 5; x++) {
    let k = 0; while (k < n && f[k] < x) k++;
    if (k < n && f[k] === x) out[x] = ks[k];
    else if (!k) out[x] = ks[0] - (REST[f[0]] - REST[x]);
    else if (k === n) out[x] = ks[n - 1] + REST[x] - REST[f[n - 1]];
    else out[x] = ks[k - 1] + (ks[k] - ks[k - 1]) * (REST[x] - REST[f[k - 1]]) / (REST[f[k]] - REST[f[k - 1]]);
  }
  return out;
}

// Gammes : le doigté d'école, par note. [tonique, mode] → doigt de chaque degré, main droite et main gauche
const SCALES = (() => {
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 11], NAT = [0, 2, 3, 5, 7, 8, 10], MEL = [0, 2, 3, 5, 7, 9, 11], out = [];
  const std = ['1231234', '1432132'];
  const major = { 11: ['1231234', '1321432'], 5: ['1234123', '1432132'], 10: ['4123123', '3214321'], 3: ['3123412', '3214321'], 8: ['3412312', '3214321'], 1: ['2312341', '3214321'], 6: ['2341231', '4321321'] };
  const minor = { 11: ['1231234', '1321432'], 5: ['1234123', '1432132'], 6: ['3412312', '4321321'], 1: ['3412312', '3214321'], 8: ['3412312', '3214321'], 3: ['3123412', '2143213'], 10: ['4123123', '2132143'] };
  const put = (k, degrees, f) => { const m = new Map(degrees.map((d, i) => [(k + d) % 12, i])); out.push({ k, major: degrees === MAJ, has: m, R: f[0], L: f[1] }); };
  for (let k = 0; k < 12; k++) { put(k, MAJ, major[k] || std); for (const M of [MIN, NAT, MEL]) put(k, M, minor[k] || std); }
  return out;
})();
const pc = (m) => ((m % 12) + 12) % 12;
const CHROMA = { R: [2, 3, 1, 3, 1, 2, 3, 1, 3, 1, 3, 1], L: [1, 3, 1, 3, 2, 1, 3, 1, 3, 1, 3, 2] };
function scales(groups, side) {
  const single = (g) => g.ks.length === 1 && g.own[0];
  for (let i = 0; i < groups.length - 1;) {
    if (!single(groups[i]) || !single(groups[i + 1])) { i++; continue; }
    const dir = Math.sign(groups[i + 1].ks[0] - groups[i].ks[0]);
    let j = i, small = true, half = 0;
    while (dir && groups[j + 1] && single(groups[j + 1])) { const d = (groups[j + 1].ks[0] - groups[j].ks[0]) * dir; if (d < 1 || d > 3 || groups[j + 1].t - groups[j].t > 0.6) break; if (d === 1) half++; if (d === 3) { if (!small) break; small = false; } j++; }
    const run = groups.slice(i, j + 1), pcs = new Set(run.map((g) => pc(g.play[0].midi)));
    if (run.length >= 7 && half === run.length - 1) run.forEach((g) => { g.school = CHROMA[side > 0 ? 'R' : 'L'][pc(g.play[0].midi)]; });
    else if (run.length >= 6 && half < run.length - 2) {
      const f = run[0].play[0].key, ends = [pc(run[0].play[0].midi), pc(run[run.length - 1].play[0].midi)];
      let best = null;
      for (const s of SCALES) {
        if (![...pcs].every((x) => s.has.has(x))) continue;
        const sig = pc((f || 0) * 7), home = s.k === (s.major ? sig : pc(sig + 9)) ? 3 : 0, score = home + (ends.includes(s.k) ? 1.5 : 0) + (s.major ? 0.2 : 0);
        if (!best || score > best.score) best = { s, score };
      }
      if (best) run.forEach((g) => { g.school = +best.s[side > 0 ? 'R' : 'L'][best.s.has.get(pc(g.play[0].midi))]; });
    }
    // une édition qui doigte cette gamme autrement a ses raisons : on la suit, elle
    if (run.some((g) => g.play[0].f0 && g.school && g.play[0].f0 !== g.school)) run.forEach((g) => { g.school = 0; });
    // au bout de la gamme, côté petit doigt, le pouce n'a plus à passer : le doigt est libre
    const top = Math.max(run[0].ks[0], run[run.length - 1].ks[0]);
    for (const g of [run[0], run[run.length - 1]]) if (g.school === 1 && g.ks[0] === top) g.school = 0;
    i = Math.max(j, i + 1);
  }
}

// frappes successives d'une main, avec les touches qu'elle tient encore
export function groupsOf(notes, side) {
  const groups = [];
  for (const n of notes) { const g = groups[groups.length - 1]; if (g && n.beat - g.beat < 0.04) g.notes.push(n); else groups.push({ beat: n.beat, t: n.t, notes: [n] }); }
  let held = [];
  for (const g of groups) {
    g.notes.sort((a, b) => side * (a.midi - b.midi));
    let hit = g.notes.filter((n, i, a) => !i || n.midi !== a[i - 1].midi);
    if (hit.length > 5) hit = [...hit.slice(0, 4), hit[hit.length - 1]];
    // une touche tenue occupe un doigt, tant que la main peut l'atteindre ; sinon c'est la pédale qui la garde
    held = held.filter((n) => n.end > g.t + 0.12 && !hit.some((x) => x.midi === n.midi));
    const lo = Math.min(...hit.map((n) => n.midi)), hi = Math.max(...hit.map((n) => n.midi)), mid = (lo + hi) / 2;
    let keep = [...held].sort((a, b) => Math.abs(a.midi - mid) - Math.abs(b.midi - mid) || b.t - a.t);
    keep = keep.filter((n) => Math.max(hi, n.midi) - Math.min(lo, n.midi) <= 14);
    while (keep.length && (hit.length + keep.length > 5 || Math.max(hi, ...keep.map((n) => n.midi)) - Math.min(lo, ...keep.map((n) => n.midi)) > 14)) keep.pop();
    // un doigté imprimé dit aussi quelles touches la main a déjà lâchées : on ne garde que celles qui laissent la place
    for (const n of hit) if (n.f0) for (const [low, room] of [[true, n.f0 - 1], [false, 5 - n.f0]]) {
      const side1 = (x) => (side * (x.midi - n.midi) < 0) === low, busy = hit.filter((x) => x !== n && side1(x)).length;
      const there = keep.filter(side1).sort((a, b) => Math.abs(a.midi - n.midi) - Math.abs(b.midi - n.midi)); keep = keep.filter((x) => !there.slice(Math.max(0, room - busy)).includes(x));
    }
    held = [...keep, ...hit];
    g.play = [...hit, ...keep].sort((a, b) => side * (a.midi - b.midi));
    g.own = g.play.map((n) => hit.includes(n)); g.one = hit.length === 1 ? g.own.indexOf(true) : -1;
    g.ks = g.play.map((n) => side * n.midi); g.bl = g.play.map((n) => isBlack(n.midi)); g.school = 0;
  }
  // arpège : des écarts de tierce ou plus, toujours dans le même sens ; la main avance et le pouce passe loin sans effort
  const go = (a, b) => (a && b && a.ks.length === 1 && b.ks.length === 1 ? b.ks[0] - a.ks[0] : 0);
  groups.forEach((g, i) => { const d = go(groups[i - 1], g), e = go(groups[i - 2], groups[i - 1]), f = go(g, groups[i + 1]); g.arp = Math.abs(d) > 2 && ((Math.abs(e) > 2 && e * d > 0) || (Math.abs(f) > 2 && f * d > 0)); });
  scales(groups, side);
  return groups;
}

const FREE = 30; // coût d'un doigté imprimé ignoré
// Chemin le moins coûteux. `miss(n, f)` ajoute un coût quand un doigté voulu n'est pas suivi
export function solve(groups, miss) {
  if (!groups.length) return [];
  const N = groups.length;
  let cost = null; const back = new Array(N);
  for (let q = 0; q < N; q++) {
    const g = groups[q], o = groups[q - 1], oo = groups[q - 2];
    g.opt = COMBOS[g.ks.length];
    g.loc = g.opt.map((f) => places(g.ks, f));
    const own = new Float64Array(g.opt.length);
    g.opt.forEach((f, x) => {
      let c = shape(g, f);
      if (g.school) c += f[0] === g.school ? -P.school : P.school;
      if (miss) g.play.forEach((n, i) => { if (g.own[i]) c += miss(n, f[i]); });
      own[x] = c;
    });
    if (!o) { cost = own; back[q] = null; continue; }
    const nb = o.opt.length, nc = g.opt.length, gap = Math.max(0.05, g.t - o.t), rest = g.t - Math.max(...o.play.map((n) => n.end));
    // un silence laisse le temps de lever la main et de la poser ailleurs ; lié, elle reste sur le clavier
    const lift = Math.max(0, Math.min(1, (rest - 0.04) / 0.2)), fast = Math.max(P.legato * (1 - lift), Math.min(1, 0.4 / gap)), k = P.floor + (1 - P.floor) * fast;
    const single = g.ks.length === 1 && o.ks.length === 1, solo = !single && g.one >= 0 && o.one >= 0;
    // coût de chaque enchaînement de deux frappes
    const two = new Float64Array(nb * nc);
    for (let b = 0; b < nb; b++) for (let c = 0; c < nc; c++) {
      const p = o.opt[b], f = g.opt[c], loc = o.loc[b];
      let v = 0;
      if (single) v = step(p[0], f[0], g.ks[0] - o.ks[0], o.bl[0], g.bl[0], fast, lift, g.arp) * k;
      else if (solo) {
        const i = o.one, j = g.one; v = step(p[i], f[j], g.ks[j] - o.ks[i], o.bl[i], g.bl[j], fast, lift) * k;
        for (let i = 0; i < f.length; i++) if (!g.own[i]) { const same = o.ks.indexOf(g.ks[i]); if (same >= 0 && p[same] !== f[i]) v += 5; }
      } else {
        let far = 0;
        for (let i = 0; i < f.length; i++) {
          const h = p.indexOf(f[i]), same = o.ks.indexOf(g.ks[i]);
          if (!g.own[i]) { if (same >= 0 && p[same] !== f[i]) v += 5; continue; } // changer de doigt sur une touche tenue
          if (same >= 0) { if (p[same] !== f[i]) v += P.keep; }
          else if (h >= 0 && Math.abs(g.ks[i] - o.ks[h]) <= 7) v += (g.ks.length === 1 || o.ks.length === 1 ? P.slide : P.slideChord) * fast * (1 - lift);
          far += Math.max(0, Math.abs(g.ks[i] - loc[f[i]]) - 1);
        }
        v += Math.min(24, far / f.length) * (P.far + P.farFast * fast) * (1 - P.lift * lift);
      }
      two[b * nc + c] = v;
    }
    const next = new Float64Array(nb * nc), from = new Int8Array(nb * nc);
    if (!oo) { for (let b = 0; b < nb; b++) for (let c = 0; c < nc; c++) next[b * nc + c] = cost[b] + two[b * nc + c] + own[c]; back[q] = from; }
    else {
      const na = oo.opt.length, line = single && oo.ks.length === 1, d1 = o.ks[0] - oo.ks[0], d2 = g.ks[0] - o.ks[0], d3 = g.ks[0] - oo.ks[0], long = g.t - oo.t < 1.4;
      // touches qu'on retrouve deux frappes plus tard : même doigt
      const again = []; if (!line && long) g.ks.forEach((x, i) => { const h = oo.ks.indexOf(x); if (h >= 0 && g.own[i] && !o.ks.includes(x)) again.push([h, i]); });
      for (let b = 0; b < nb; b++) for (let c = 0; c < nc; c++) {
        const y = o.opt[b], z = g.opt[c];
        let best = Infinity, who = 0;
        for (let a = 0; a < na; a++) {
          const x = oo.opt[a];
          let v = cost[a * nb + b];
          if (line) {
            const i = x[0], j = y[0], l = z[0];
            if (d3 === 0) { if (i !== l && d1) v += P.back * k; }
            else if (i === l) { if (long) v += P.twice * k; }
            else if ((l > i) === (d3 > 0)) v += Math.min(3, stretch(Math.min(i, l), Math.max(i, l), Math.abs(d3)) * P.skip) * k;
            else if (i !== 1 && l !== 1 && j !== 1) v += P.turnBack * k;
            if ((j > i) !== (d1 > 0) && (l > j) !== (d2 > 0) && i !== j && j !== l && d1 * d2 < 0) v += P.zig * k;
            // le pouce qui repasse après une seule note : trop de passages
            if (d1 > 0 && d2 > 0 && i === 1 && j === 2 && l === 1) v += P.short; else if (d1 < 0 && d2 < 0 && i === 1 && j > 1 && l === 1) v += P.shortDown;
          } else for (const [h, i] of again) if (x[h] !== z[i]) v += P.again * k;
          if (v < best) { best = v; who = a; }
        }
        next[b * nc + c] = best + two[b * nc + c] + own[c]; from[b * nc + c] = who;
      }
      back[q] = from;
    }
    cost = next;
  }
  // on remonte le chemin
  let bi = 0; for (let i = 1; i < cost.length; i++) if (cost[i] < cost[bi]) bi = i;
  const path = new Array(N), nc = groups[N - 1].opt.length;
  if (N === 1) return [groups[0].opt[bi]];
  let b = Math.floor(bi / nc), c = bi % nc;
  for (let q = N - 1; q >= 1; q--) { path[q] = groups[q].opt[c]; const a = back[q][b * groups[q].opt.length + c]; c = b; b = a; }
  path[0] = groups[0].opt[c];
  return path;
}
// Deux passages identiques gardent les mêmes doigts : on retient, pour chaque dessin, le doigté le plus fréquent
function votes(groups, path) {
  const seen = new Map(), R = 3, sig = groups.map((g) => g.ks.filter((_, i) => g.own[i]));
  const key = (i, oct) => {
    let s = `${oct ? ((sig[i][0] % 12) + 12) % 12 : sig[i][0]}`;
    for (let j = i - R; j <= i + R; j++) { const g = groups[j]; s += g && Math.abs(g.t - groups[i].t) < 2.5 ? '|' + Math.round((g.beat - groups[i].beat) * 12) + ':' + sig[j].map((x) => x - sig[i][0]).join(',') : '|-'; }
    return s;
  };
  const keys = groups.map((g, i) => key(i, true));
  groups.forEach((g, i) => { const f = path[i].filter((_, x) => g.own[x]).join(''), k = keys[i]; if (!seen.has(k)) seen.set(k, new Map()); const m = seen.get(k); m.set(f, (m.get(f) || 0) + (g.play.some((n) => n.f0) ? 1.5 : 1)); });
  const out = new Map(); let differ = false;
  groups.forEach((g, i) => { const m = seen.get(keys[i]); if (m.size < 2) return; differ = true; const w = [...m].sort((a, b) => b[1] - a[1])[0][0]; g.play.filter((_, x) => g.own[x]).forEach((n, x) => out.set(n, +w[x])); });
  return differ ? out : null;
}

export function addFingers(song) {
  if (song.fingered) return song;
  for (const n of song.notes) n.key = song.measures?.[n.m]?.fifths || 0;
  for (const [h, side] of [['R', 1], ['L', -1]]) {
    const groups = groupsOf(song.notes.filter((n) => n.hand === h), side);
    // accord dont les doigtés ont été relevés à l'envers
    for (const g of groups) { const m = g.play.filter((n, i) => g.own[i] && n.f0); if (m.length > 1 && m.every((n, i) => !i || n.f0 < m[i - 1].f0)) { const f = m.map((n) => n.f0).reverse(); m.forEach((n, i) => { n.f0 = f[i]; }); } }
    // le doigté de l'édition l'emporte, sauf s'il est injouable avec ce qui l'entoure
    const own = (n, f) => (n.f0 && n.f0 !== f ? FREE : 0);
    let path = solve(groups, own);
    for (let turn = 0; turn < 3; turn++) { const v = votes(groups, path); if (!v) break; path = solve(groups, (n, f) => own(n, f) + (v.has(n) && v.get(n) !== f ? 2.5 : 0)); }
    path.forEach((f, i) => {
      groups[i].play.forEach((n, k) => { if (groups[i].own[k]) n.f = f[k]; });
      // une note de trop dans un accord prend le doigt de la plus proche
      for (const n of groups[i].notes) n.f ??= [...groups[i].play].sort((a, b) => Math.abs(a.midi - n.midi) - Math.abs(b.midi - n.midi))[0].f;
    });
  }
  for (const n of song.notes) delete n.key;
  song.fingered = true;
  return song;
}
