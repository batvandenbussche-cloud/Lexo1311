// Arrangements pour piano écrits pour l'application.
// L'hiver : les parties de cordes de Vivaldi (Mutopia, CC BY-SA 3.0) ramenées à deux mains.
// Carol of the Bells : arrangement libre sur le thème de Shchedryk (Leontovytch, 1916, domaine public).
const near = (a, b) => Math.abs(a - b) < 0.02;
const out = (R, L, raw) => ({ tracks: [{ name: 'up', notes: R }, { name: 'down', notes: L }], tempos: [{ beat: 0, spq: 1 }], timesigs: raw.timesigs.slice(0, 1), keysigs: raw.keysigs.slice(0, 1), pedals: [] });
const parts = (raw) => { const p = (k) => raw.tracks.find((t) => t.name.startsWith(k)).notes; return { solo: p('solo'), v1: p('violinone'), v2: p('violintwo'), va: p('viola'), vc: p('cello') }; };
// note ramenée à l'octave qui tombe juste au-dessus de la basse
const above = (m, bass, gap) => { let x = m; while (x - bass >= 12 + gap) x -= 12; while (x - bass < gap) x += 12; return x; };

export function winter(raw) {
  const P = parts(raw), R = [], L = [], at = (l, b) => l.filter((n) => near(n.beat, b)), top = (l) => l.reduce((a, n) => (!a || n.midi > a.midi ? n : a), null);
  const end = Math.max(...P.solo.map((n) => n.beat)), step = 0.125;
  // le violon solo se détache quand il ne double pas les premiers violons
  const alone = new Set(P.solo.filter((n) => !P.v1.some((o) => o.midi === n.midi && Math.abs(o.beat - n.beat) < 0.01)).map((n) => Math.floor(n.beat + 0.001)));
  for (let b = 46 * 4; b < 55 * 4; b++) alone.add(b);
  // archets rapides sur une même note : des doubles croches au piano
  const rapid = (l) => { const has = (m, b) => l.some((o) => o.midi === m && near(o.beat, b)); return l.filter((n) => near(n.beat * 4, Math.round(n.beat * 4)) || !(has(n.midi, n.beat - step) || has(n.midi, n.beat + step))); };
  for (const k in P) P[k] = rapid(P[k]);
  const add = (H, b, dur, midi, vel) => { if (!H.some((n) => near(n.beat, b) && n.midi === midi)) H.push({ beat: b, dur, midi, vel, ch: 0 }); };
  let bass = 53;
  for (let i = 0; i * step <= end + 0.01; i++) {
    const b = i * step, bar = Math.floor(b / 4 + 0.001) + 1, s = at(P.solo, b), solo = alone.has(Math.floor(b + 0.001)), strings = [...at(P.v1, b), ...at(P.v2, b), ...at(P.va, b)], c = top(at(P.vc, b)), on8 = near(b * 2, Math.round(b * 2));
    if (c) bass = c.midi;
    if (solo) {
      for (const n of s) add(R, b, n.dur, n.midi, 84);
      if (bar >= 47 && bar <= 55) {
        // violons en doubles croches sous le chant : basse et accord brisé à gauche
        if (!strings.length) continue;
        const ps = [...new Set(strings.map((n) => n.midi % 12))], lo = Math.min(...strings.map((n) => n.midi)), g = above(lo, 43, 0), up = [...new Set(ps.map((p) => above(p, g, 3)))].sort((x, y) => x - y), k = Math.round(b * 4) % 4;
        if (near(b * 4, Math.round(b * 4))) add(L, b, 0.24, k === 0 ? g : k === 2 ? up[0] : up[up.length - 1], k ? 52 : 62);
        continue;
      }
      if (c || strings.length) {
        if (!on8) continue;
        if (!c) { const m = strings.map((n) => above(n.midi, 48, 0)).sort((x, y) => x - y); for (const x of new Set(m)) add(L, b, strings[0].dur, x, 56); continue; }
        add(L, b, c.dur, c.midi, 64);
        const ps = [...new Set(strings.map((n) => above(n.midi, c.midi, 3)))].sort((x, y) => x - y);
        for (const x of ps.slice(-2)) if (x - c.midi <= 12) add(L, b, c.dur, x, 54);
      }
      continue;
    }
    // tutti : le dessus à droite avec ce qui tient dans la main, le reste au-dessus de la basse
    const all = [...s, ...strings]; if (!all.length && !c) continue;
    const t = top(all), left = [];
    if (t) {
      const ms = [...new Set(all.map((n) => n.midi))].sort((x, y) => y - x), keep = ms.filter((m) => t.midi - m <= 12).slice(0, 3);
      for (const m of keep) add(R, b, t.dur, m, 80);
      for (const m of ms) if (!keep.includes(m)) left.push(m);
    }
    if (c) {
      add(L, b, c.dur, c.midi, 68);
      if (on8) for (const m of left.slice(0, 1)) { const x = above(m, c.midi, 2); if (x - c.midi <= 12) add(L, b, c.dur, x, 58); }
    } else if (left.length && on8) for (const m of left.slice(0, 2)) add(L, b, 0.45, above(m, 48, 0), 58);
  }
  // la gauche ne refrappe pas une touche que la droite tient
  const free = L.filter((n) => !R.some((o) => o.midi === n.midi && o.beat < n.beat + 0.01 && o.beat + o.dur > n.beat + 0.06));
  return { ...out(trim(R), trim(free), raw), minor: true };
}

export function largo(raw) {
  const P = parts(raw), R = P.solo.map((n) => ({ ...n, vel: 86 })), L = [];
  for (const c of P.vc) if (near(c.beat, Math.round(c.beat))) {
    const last = c.beat > 67;
    L.push({ beat: c.beat, dur: last ? c.dur : 0.95, midi: c.midi, vel: 58, ch: 0 });
    if (last) { L.push({ ...c, midi: c.midi + 7, vel: 50 }, { ...c, midi: c.midi + 12, vel: 50 }); continue; }
    let was = 0;
    for (const o of [0.25, 0.5, 0.75]) {
      const n = P.v2.find((x) => near(x.beat, c.beat + o)); if (!n) continue;
      let x = above(n.midi, c.midi, 5); if (x === was) { const w = P.v1.find((v) => near(v.beat, c.beat + o)); if (w) x = above(w.midi, c.midi, 5); }
      L.push({ beat: c.beat + o, dur: 0.24, midi: x, vel: 46, ch: 0 }); was = x;
    }
  }
  return out(trim(R), trim(L), raw);
}

// une note s'arrête quand la même main rejoue la touche, et jamais deux fois la même touche au même instant
function trim(H) {
  H.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  H.forEach((n, i) => { for (let k = i + 1; k < H.length; k++) if (H[k].midi === n.midi) { n.dur = Math.min(n.dur, Math.max(0.05, H[k].beat - n.beat)); break; } n.dur = Math.max(0.1, Math.min(n.dur, 4)); });
  return H;
}

export function carol() {
  const R = [], L = []; let m = 0;
  const put = (H, bar, b, d, ms, v) => { for (const x of [ms].flat()) H.push({ beat: bar * 3 + b, dur: d * 0.95, midi: x, vel: v, ch: 0 }); };
  const bell = (add = [0], v = 72, up = 0) => { [[0, 1, 70], [1, 0.5, 69], [1.5, 0.5, 70], [2, 1, 67]].forEach(([b, d, n]) => put(R, m, b, d, add.map((a) => n + a + up), v)); };
  const high = (v, up = 0) => { [[0, 1, [70, 74]], [1, 0.5, [69, 72]], [1.5, 0.5, [70, 74]], [2, 1, [67, 70]]].forEach(([b, d, n]) => put(R, m, b, d, n.map((x) => x + up), v)); };
  const waltz = (t, v) => { put(L, m, 0, 1, t[0], v + 6); put(L, m, 1, 1, t[1], v); put(L, m, 2, 1, t[2], v); };
  const run = (t, v) => t.forEach((n, i) => put(L, m, i * 0.5, 0.5, n, i ? v : v + 8));
  // 1. le carillon seul, puis la basse qui descend sol, fa, mi bémol, ré
  for (let i = 0; i < 4; i++, m++) bell([0], 58);
  for (let i = 0; i < 4; i++, m++) { bell([0], 62); put(L, m, 0, 3, [55, 53, 51, 50][i], 56); }
  for (let i = 0; i < 4; i++, m++) { bell([0], 66); put(L, m, 0, 3, [[43, 55], [41, 53], [39, 51], [38, 50]][i], 60); }
  // 2. accords en noires
  const W = [[43, 50, 58], [41, 50, 58], [39, 46, 55], [38, 50, 55]];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++, m++) { bell([0], 72); waltz(W[i], 60); }
  // 3. le carillon à la tierce, croches à gauche
  const A = [[43, 50, 55, 58, 55, 50], [41, 50, 53, 58, 53, 50], [39, 46, 51, 55, 51, 46], [38, 45, 50, 54, 50, 45]];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++, m++) { high(78); run(A[i], 62); }
  // 4. cloches hautes : une descente en marches
  const C = [[[79, 1], [79, 0.5], [77, 0.5], [75, 1]], [[77, 1], [77, 0.5], [75, 0.5], [74, 1]], [[75, 1], [75, 0.5], [74, 0.5], [72, 1]], [[74, 1], [74, 0.5], [72, 0.5], [70, 1]]];
  const D = [[36, 43, 51, 55, 51, 43], [46, 53, 58, 62, 58, 53], [36, 43, 51, 55, 51, 43], [43, 50, 55, 58, 55, 50]];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++, m++) { let b = 0; for (const [n, d] of C[i]) { put(R, m, b, d, k ? [n - 12, n] : n, 84); b += d; } run(D[i], 66); }
  // 5. la montée sur la dominante
  for (let k = 0; k < 2; k++) {
    [62, 64, 66, 67, 69, 70].forEach((n, i) => put(R, m, i * 0.5, 0.5, n, 74 + i)); put(L, m, 0, 3, [38, 50], 66); m++;
    [72, 70, 69, 67, 66, 64].forEach((n, i) => put(R, m, i * 0.5, 0.5, n, 80)); put(L, m, 0, 3, [38, 50, 54], 66); m++;
  }
  // 6. le carillon en octaves, à pleine voix
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++, m++) { bell([0, 12], 94); run(k ? A[i] : [[31, 43, 50, 55, 50, 43], [29, 41, 50, 53, 50, 41], [27, 39, 46, 51, 46, 39], [26, 38, 45, 50, 45, 38]][i], 76); }
  // 7. il s'éloigne
  for (let i = 0; i < 4; i++, m++) { bell([0], 66); waltz(W[i], 52); }
  for (let i = 0; i < 4; i++, m++) { bell([0], 56); put(L, m, 0, 3, [55, 53, 51, 50][i], 48); }
  for (let i = 0; i < 2; i++, m++) bell([0], 46);
  put(R, m, 0, 3, [67, 70, 74], 44); put(L, m, 0, 3, [43, 50], 44);
  return { tracks: [{ name: 'up', notes: R }, { name: 'down', notes: L }], tempos: [{ beat: 0, spq: 1 }], timesigs: [{ beat: 0, num: 3, den: 4 }], keysigs: [{ beat: 0, fifths: -2 }], pedals: [] };
}
