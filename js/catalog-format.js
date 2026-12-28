// Lecture des morceaux de la bibliothèque (format compact fabriqué par tools/build.mjs).
const T = 480;
export function decode(j) {
  const notes = (a) => { const out = []; let p = 0; for (let i = 0; i < a.length; i += 4) { p += a[i]; out.push({ beat: p / T, dur: a[i + 1] / T, midi: a[i + 2], vel: a[i + 3], ch: 0 }); } return out; };
  // notes écrites sur la portée de l'autre main
  const cross = (list, idx, staff) => { let p = 0; for (const d of idx || []) { p += d; list[p].staff = staff; } return list; };
  // doigtés imprimés dans l'édition
  const finger = (list, f) => { let p = 0; for (const v of f || []) { p += Math.floor(v / 10); list[p].f0 = v % 10; } return list; };
  return {
    sure: true, // les mains ont été vérifiées : ne plus y toucher
    tracks: [{ name: 'Main droite', notes: finger(cross(notes(j.R), j.XR, 'L'), j.FR) }, { name: 'Main gauche', notes: finger(cross(notes(j.L), j.XL, 'R'), j.FL) }],
    tempos: j.tempos.map(([b, spq]) => ({ beat: b / T, spq })), timesigs: j.sigs.map(([b, num, den]) => ({ beat: b / T, num, den })),
    minor: !!j.minor,
    ...(j.bars ? { bars: j.bars.map((b) => b / T) } : {}),
    keysigs: j.keys.map(([b, fifths]) => ({ beat: b / T, fifths })), pedals: j.ped.map(([b, on]) => ({ beat: b / T, on: !!on, ch: 0 })),
  };
}
