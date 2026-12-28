const seq = (list, start = 0) => { let b = start; const out = []; for (const [m, dur] of list) { for (const x of [m].flat()) if (x) out.push({ beat: b, dur: dur * 0.95, midi: x, vel: 78, ch: 0 }); b += dur; } return out; };

export function ode() {
  const E = 64, F = 65, G = 67, D = 62, C = 60;
  const a = [[E, 1], [E, 1], [F, 1], [G, 1], [G, 1], [F, 1], [E, 1], [D, 1], [C, 1], [C, 1], [D, 1], [E, 1]];
  const a1 = [...a, [E, 1.5], [D, 0.5], [D, 2]], a2 = [...a, [D, 1.5], [C, 0.5], [C, 2]];
  const b = [[D, 1], [D, 1], [E, 1], [C, 1], [D, 1], [E, 0.5], [F, 0.5], [E, 1], [C, 1], [D, 1], [E, 0.5], [F, 0.5], [E, 1], [D, 1], [C, 1], [D, 1], [55, 2]];
  const la = [[[48, 52], 4], [[47, 55], 4], [[48, 52], 4]];
  const l1 = [...la, [[43, 55], 4]], l2 = [...la, [[43, 53], 2], [[48, 52], 2]];
  const lb = [[[43, 55], 4], [[43, 55], 4], [[43, 55], 2], [[44, 52], 2], [[45, 52], 1], [[42, 50], 1], [43, 2]];
  return { tracks: [{ name: 'Main droite', notes: seq([...a1, ...a2, ...b, ...a2]) }, { name: 'Main gauche', notes: seq([...l1, ...l2, ...lb, ...l2]) }], tempos: [{ beat: 0, spq: 60 / 100 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [{ beat: 0, fifths: 0 }], pedals: [] };
}
