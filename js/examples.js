// Deux morceaux du domaine public pour essayer l'application sans rien importer.

const seq = (list, start = 0) => { let b = start; const out = []; for (const [m, dur] of list) { for (const x of [m].flat()) if (x) out.push({ beat: b, dur: dur * 0.95, midi: x, vel: 78, ch: 0 }); b += dur; } return out; };

function ode() {
  const E = 64, F = 65, G = 67, D = 62, C = 60;
  const a = [[E, 1], [E, 1], [F, 1], [G, 1], [G, 1], [F, 1], [E, 1], [D, 1], [C, 1], [C, 1], [D, 1], [E, 1]];
  const a1 = [...a, [E, 1.5], [D, 0.5], [D, 2]], a2 = [...a, [D, 1.5], [C, 0.5], [C, 2]];
  const b = [[D, 1], [D, 1], [E, 1], [C, 1], [D, 1], [E, 0.5], [F, 0.5], [E, 1], [C, 1], [D, 1], [E, 0.5], [F, 0.5], [E, 1], [D, 1], [C, 1], [D, 1], [55, 2]];
  const la = [[[48, 52], 4], [[47, 55], 4], [[48, 52], 4]];
  const l1 = [...la, [[43, 55], 4]], l2 = [...la, [[43, 53], 2], [[48, 52], 2]];
  const lb = [[[43, 55], 4], [[43, 55], 4], [[43, 55], 2], [[44, 52], 2], [[45, 52], 1], [[42, 50], 1], [43, 2]];
  return { tracks: [{ name: 'Main droite', notes: seq([...a1, ...a2, ...b, ...a2]) }, { name: 'Main gauche', notes: seq([...l1, ...l2, ...lb, ...l2]) }], tempos: [{ beat: 0, spq: 60 / 100 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [{ beat: 0, fifths: 0 }], pedals: [] };
}

function prelude() {
  const ch = [[60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76], [60, 64, 69, 76, 81], [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72], [57, 60, 64, 67, 72], [50, 57, 62, 66, 72], [55, 59, 62, 67, 71]];
  const R = [], L = [];
  const n = (l, beat, dur, midi) => l.push({ beat, dur, midi, vel: 70, ch: 0 });
  ch.forEach((c, i) => { for (const h of [0, 2]) { const b = i * 4 + h; n(L, b, 2, c[0]); n(L, b + 0.25, 1.75, c[1]); [2, 3, 4, 2, 3, 4].forEach((k, j) => n(R, b + 0.5 + j * 0.25, 0.25, c[k])); } });
  [43, 55].forEach((m) => n(L, 44, 4, m)); [59, 62, 67].forEach((m) => n(R, 44, 4, m));
  return { tracks: [{ name: 'Main droite', notes: R }, { name: 'Main gauche', notes: L }], tempos: [{ beat: 0, spq: 60 / 66 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [{ beat: 0, fifths: 0 }], pedals: [] };
}

export const EXAMPLES = [
  { id: 'ex-ode', title: 'Ode à la joie', by: 'Beethoven, version facile', raw: ode },
  { id: 'ex-prelude', title: 'Prélude en do majeur (début)', by: 'Bach, BWV 846', raw: prelude },
];
