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

// Canon de Pachelbel : le premier violon à droite, doublé par les deux autres quand ils tombent sous la main ; la basse et ses accords à gauche.
export function canon(raw) {
  const P = (k) => raw.tracks.find((t) => t.name.replace(':', '') === k).notes, v = P('violinI'), low = [...P('violinII'), ...P('violinIII')], bass = P('violoncello');
  const R = [], L = [], ROOT = { 50: [2, 6, 9], 45: [9, 1, 4], 47: [11, 2, 6], 42: [6, 9, 1], 43: [7, 11, 2], 38: [2, 6, 9] }, end = Math.max(...bass.map((n) => n.beat));
  const put = (H, b, d, m, vel) => { if (!H.some((n) => near(n.beat, b) && n.midi === m)) H.push({ beat: b, dur: d, midi: m, vel, ch: 0 }); };
  for (const n of v) {
    const bar = n.beat / 4 + 1, big = bar >= 47;
    if (near(n.beat, end)) continue;
    put(R, n.beat, n.dur, n.midi, big ? 88 : bar < 11 ? 72 : 80);
    if (!near(n.beat, Math.round(n.beat)) || n.dur < 0.45) continue;
    const under = [...new Set(low.filter((o) => o.beat < n.beat + 0.02 && o.beat + o.dur > n.beat + 0.1 && o.dur > 0.2).map((o) => o.midi))].filter((m) => n.midi - m >= 3 && n.midi - m <= (big ? 12 : 9)).sort((x, y) => y - x);
    for (const m of under.slice(0, big ? 2 : 1)) put(R, n.beat, n.dur, m, big ? 74 : 64);
  }
  for (const c of bass) {
    const b = c.beat, bar = Math.floor(b / 4 + 0.001) + 1, ps = ROOT[c.midi], g = c.midi;
    if (near(b, end)) continue;
    // sous la main droite : sa note la plus grave pendant ce temps
    const roof = Math.min(74, ...R.filter((n) => n.beat < b + 0.98 && n.beat + n.dur > b + 0.05).map((n) => n.midi));
    const up = ps.map((p) => { let x = p; while (x <= g + 2) x += 12; return x; }).filter((x) => x < roof && x - g <= 12).sort((x, y) => x - y);
    if (bar < 3 || !up.length) { put(L, b, 0.95, g, 62); continue; }
    const fast = bar >= 19 && bar < 23, vel = bar >= 47 ? 62 : 52, chord = up.slice(-2);
    if (fast) { for (const x of [g, ...chord]) put(L, b, 0.95, x, vel); continue; }
    put(L, b, 0.5, g, vel + 10);
    if (bar < 11) put(L, b + 0.5, 0.48, up.find((x) => x - g === 7) ?? up[up.length - 1], vel);
    else if (bar >= 47 && up.length === 3) [up[0], up[1], up[2]].forEach((x, i) => put(L, b + 0.25 * (i + 1), 0.25, x, vel));
    else for (const x of chord) put(L, b + 0.5, 0.45, x, vel);
  }
  for (const m of [66, 69, 74]) put(R, end, 4, m, 70);
  for (const m of [38, 45, 50]) put(L, end, 4, m, 60);
  return out(trim(R), trim(L), raw);
}

// Lacrimosa : chœur et orchestre de Mozart et Süssmayr, d'après la réduction publiée chez Oliver Ditson (Boston, XIXe siècle, domaine public).
// Une ligne par mesure ; durées en croches ; « . » = silence.
const LACRIMOSA = {
  1: ['. C#5 D5 . G#5 A5 . D5 C#5 . C6 Bb5', 'D4+F4:2 . F4+A4:2 . E4+G4:2 . G4+C#5:2 .'],
  2: ['. A5 D6 . Bb5 G5 . E5 F5 . A5 C#5', 'F4+D5:2 . G3+E4:2 . A3+D4:2 . A3+G4:2 .'],
  3: ['F4+A4:3 A4 A4+F5 F4+D5 G4+Bb4+D5:3 G4+C#5 Bb4 A4', 'D3 A3 D4 F3 A3 D4 E3 Bb3 D4 A2 A3 .'],
  4: ['D4+F4+A4:3 A4 A4+F5 F4+D5 G4+Bb4+D5:3 G4+C#5 Bb4 A4', 'D3 A3 D4 F3 A3 D4 E3 Bb3 D4 A2 A3 .'],
  5: ['D4 D4 A3 C#4+E4 E4 A3 D4+F4 F4 D4 C4+E4+G4 G4 C4', 'D2+D3 F3 . A1+A2 . . D2+D3 A3 . C2+C3 . .'],
  6: ['C4+F4+A4 A4 F4 E4+G#4+B4 B4 E4 E4+A4+C5 C5 A4 G4+B4+D5 D5 G4', 'F2+F3 . . E2+E3 . . A2 E3 . G2 D3 .'],
  7: ['G4+C5+Eb5:3 G4+C5+E5:3 F4+C5+F5:3 A4+F#5:3', 'C3 G3 C4 Bb2 G3 C4 A2 F3 C4 C3 A3 Eb4'],
  8: ['G4+D5+G5:3 D5+F5+G#5:3 D5+F5+A5:3 E4+A4:2 .', 'B2 G3 D4 Bb2 F3 D4 A2 F3 D4 A2+A3:2 .'],
  9: ['E4+G4+A4:3 G4+A4 Bb4 A4 D4+F4+A4:3 A4 A4+F5 F4+D5', 'C#3 A3 E4 A2 A3 E4 D3 A3 D4 A2 F3 D4'],
  10: ['G4+C#5:3 G4+C#5 D5 E5 A4+E5:3 F4+D5:2 .', 'E3 A3 Bb3 A2 G3 A3 F3 A3 D4 A2 F3 A3'],
  11: ['Bb4+Eb5:3 Bb4+Eb5 G5 Bb4+Eb5 Bb4+Eb5:3 Bb4+D5:2 .', 'G2 Eb3 Bb3 G2 Eb3 Bb3 Ab2 F3 Bb3 Ab2 F3 Bb3'],
  12: ['A4+D5:3 A4+D5 F5 G4+E5 G4+E5:3 D5 Bb4 Ab4', 'A2 F3 D4 A2 F3 A3 Bb2 G3 D4 Bb2 F3 D4'],
  13: ['Ab4+D5:3 G4+D5 G5 F5 C5+F5:3 G4+E5 C5 Bb4', 'B2 F3 D4 B2 G3 D4 C3 G3 C4 C3 G3 C4'],
  14: ['G4+Bb4+E5:3 Bb4+E5 A5 G5 E5+G5:3 D5+F5:3', 'C#3 G3 Bb3 C#3 G3 E4 D3 A3 D4 D3 A3 D4'],
  15: ['F4+Ab4+B4:3 F4+Ab4+C5:3 F4+Ab4+D5:3 F4+Ab4+D5:3', 'D3+D4:3 C3+C4:3 B2+B3:3 B2+B3:3'],
  16: ['F4+Ab4+D5:3 F4+Ab4+C5:3 F4+Ab4+B4:3 F4+Ab4+B4:3', 'B2+B3:3 C3+C4:3 C#3+C#4:3 C#3+C#4:3'],
  17: ['F4+G4+B4:3 E4+G4+C5:3 E4+G4+D5:3 F4+C5:2 F5', 'D3+D4:3 C3+C4:3 Bb2+Bb3:3 A2+A3:3'],
  18: ['F4+Bb4+D5+F5:3 F4+F5 D5 B4 F4+C5:3 E4+C5 Bb4 G4', 'Bb2 F3 Bb3 D3 F3 Ab3 C3 F3 A3 C3 G3 Bb3'],
  19: ['F4:3 C4+Eb4+F4:3 Bb3+D4+F4:3 F4+A4 C5 F5', 'F2 C3 A3 A2 F3 . Bb2 F3 . C3 F3 Eb4'],
  20: ['F4+Bb4+D5+F5:3 F4+F5 D5 B4 F4+C5:3 E4+C5 Bb4 G4', 'Bb2 F3 Bb3 D3 F3 Ab3 C3 F3 A3 C3 G3 Bb3'],
  21: ['F4:2 . D4+A4:3 D4+G4:3 C#4+E4:2 A4', 'F2 C3 A3 F2 D3 A3 E2 D3 Bb3 A1 E3 A3'],
  22: ['D4+F4+A4:3 A4 A4+F5 F4+D5 G4+Bb4+D5:3 G4+C#5 Bb4 A4', 'D2 D3 A3 F2 D3 A3 E2 D3 Bb3 A2 E3 A3'],
  23: ['D4+F4+A4:3 A4 A4+F5 F4+D5 G4+Bb4+D5:3 G4+C#5 Bb4 A4', 'D3 A3 D4 F3 A3 D4 E3 Bb3 D4 A2 E3 A3'],
  24: ['D4+F4:3 D4+F#4+C5:3 D4+G4+D5:3 D4+F#4+C5:3', 'D2 D3 A3 F#2 D3 A3 G2 D3 Bb3 D2 D3 A3'],
  25: ['Eb4+G4+Bb4:3 Eb4+A4:3 E4+G4:3 D4+F4:3', 'G2 Eb3 G3 C3 Eb3 G3 C#3 G3 Bb3 D3 F3 A3'],
  26: ['D4+E4:3 B3+D4:3 A3+C#4:3 A3+D4:3', 'G2 D3 G3 G#2 D3 F3 A2 E3 G3 A2 D3 F3'],
  27: ['C#4+E4:3 D4+F4:3 D4+E4:3 A3+C#4:3', 'A2 E3 A3 A2 F3 A3 A2 E3 A3 A2 E3 G3'],
  28: ['A3+D4:3 C4+F#4:3 F#4+A4:3 A4+C5:3', 'D3:3 D3+A3:3 D3+C4:3 D3+F#3:3'],
  29: ['D4+G4+Bb4:6 G4+Bb4+D5:6', 'G2:3 D3:3 Bb2:3 G2:3'],
  30: ['F#4+A4+D5:12', 'D2+A2+D3:12'],
};
export function lacrimosa() {
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, R = [], L = [];
  const pitch = (s) => { const [, l, a, o] = s.match(/^([A-G])([#b]?)(-?\d)$/); return PC[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + (+o + 1) * 12; };
  const loud = { 7: 78, 8: 92, 9: 64, 10: 66, 11: 90, 12: 88, 13: 88, 14: 86, 15: 58, 16: 56, 17: 54, 18: 72, 19: 64, 20: 74, 21: 84, 22: 92, 23: 90, 29: 92, 30: 96 };
  for (const [m, hands] of Object.entries(LACRIMOSA)) hands.forEach((line, h) => {
    let t = 0;
    for (const k of line.split(' ')) {
      const [ns, d = 1] = k.split(':'), v = (loud[m] || 66) - (h ? 14 : 0) - (h && t % 3 ? 6 : 0);
      if (ns !== '.') for (const x of ns.split('+')) (h ? L : R).push({ beat: (+m - 1) * 6 + t / 2, dur: (+d / 2) * 0.97, midi: pitch(x), vel: v, ch: 0 });
      t += +d;
    }
    if (t !== 12) throw new Error(`Lacrimosa mesure ${m} main ${h} : ${t} croches`);
  });
  return { minor: true, tracks: [{ name: 'up', notes: R }, { name: 'down', notes: L }], tempos: [{ beat: 0, spq: 1 }], timesigs: [{ beat: 0, num: 12, den: 8 }], keysigs: [{ beat: 0, fifths: -1 }], pedals: [] };
}
