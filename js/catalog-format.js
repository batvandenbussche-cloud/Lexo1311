// Lecture des morceaux de la bibliothèque (format compact fabriqué par tools/build.mjs).
const T = 480;
export function decode(j) {
  const notes = (a) => { const out = []; let p = 0; for (let i = 0; i < a.length; i += 4) { p += a[i]; out.push({ beat: p / T, dur: a[i + 1] / T, midi: a[i + 2], vel: a[i + 3], ch: 0 }); } return out; };
  return {
    tracks: [{ name: 'Main droite', notes: notes(j.R) }, { name: 'Main gauche', notes: notes(j.L) }],
    tempos: j.tempos.map(([b, spq]) => ({ beat: b / T, spq })), timesigs: j.sigs.map(([b, num, den]) => ({ beat: b / T, num, den })),
    ...(j.bars ? { bars: j.bars.map((b) => b / T) } : {}),
    keysigs: j.keys.map(([b, fifths]) => ({ beat: b / T, fifths })), pedals: j.ped.map(([b, on]) => ({ beat: b / T, on: !!on, ch: 0 })),
  };
}
