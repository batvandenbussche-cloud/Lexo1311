// Airs traditionnels, arrangés simplement pour l'application.
// Mélodie : « note/durée » ; accords : un par mesure, ou deux séparés par une virgule.
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('note ' + s); return N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const CH = { C: [48, 55, 60, 64], F: [41, 48, 53, 57], G: [43, 50, 55, 59], D: [50, 57, 62, 66], Bb: [46, 53, 58, 62], Am: [45, 52, 57, 60], E: [40, 47, 52, 56], C7: [48, 55, 58, 64], D7: [38, 45, 48, 54], Dm: [50, 57, 62, 65] };

function make({ num, den = 4, bpm, fifths = 0, mel, ch }) {
  const len = num * 4 / den, R = [], L = [];
  mel.split('|').forEach((bar, i) => {
    let b = i * len;
    for (const x of bar.trim().split(/\s+/)) { const [n, d = '1'] = x.split('/'); if (n !== 'r') R.push({ beat: b, dur: +d * 0.95, midi: midi(n), vel: 82, ch: 0 }); b += +d; }
    if (Math.abs(b - (i + 1) * len) > 1e-6) throw new Error(`mesure ${i + 1} : ${b - i * len} temps au lieu de ${len}`);
  });
  ch.trim().split(/\s+/).forEach((c, i) => {
    if (c === '-') return;
    const parts = c.split(','), d = len / parts.length;
    parts.forEach((p, k) => {
      const t = CH[p], b = i * len + k * d, put = (o, x, m) => L.push({ beat: b + o, dur: x * 0.95, midi: m, vel: 62, ch: 0 });
      if (d === 4) { put(0, 1, t[0]); put(1, 1, t[1]); put(2, 1, t[2]); put(3, 1, t[1]); }
      else if (d === 3 && den === 4) { put(0, 1, t[0]); put(1, 1, t[1]); put(2, 1, t[2]); }
      else if (d === 3) { put(0, 1.5, t[0]); put(1.5, 1.5, t[1]); }
      else { put(0, d / 2, t[0]); put(d / 2, d / 2, t[1]); }
    });
  });
  return { tracks: [{ notes: R }, { notes: L }], tempos: [{ beat: 0, spq: 60 / bpm }], timesigs: [{ beat: 0, num, den }], keysigs: [{ beat: 0, fifths }], pedals: [] };
}

const gsA = 'C5/1 D5/.5 E5/.75 F5/.25 E5/.5|D5/1 B4/.5 G4/.75 A4/.25 B4/.5', gsB = 'G5/1.5 G5/.75 F5/.25 E5/.5|D5/1 B4/.5 G4/.75 A4/.25 B4/.5';
const gsE1 = 'C5/1 A4/.5 A4/.75 G#4/.25 A4/.5|B4/1 G#4/.5 E4/1.5', gsE2 = 'C5/.75 B4/.25 A4/.5 G#4/.75 F#4/.25 G#4/.5|A4/1.5 A4/1.5';
export const FOLK = {
  anniversaire: make({ num: 3, bpm: 108, fifths: -1, mel: 'r/2 C4/.75 C4/.25|D4 C4 F4|E4/2 C4/.75 C4/.25|D4 C4 G4|F4/2 C4/.75 C4/.25|C5 A4 F4|E4 D4 Bb4/.75 Bb4/.25|A4 F4 G4|F4/3', ch: '- F C7 C7 F F Bb F F' }),
  greensleeves: make({ num: 6, den: 8, bpm: 72, mel: ['r/2.5 A4/.5', gsA, 'C5/1 A4/.5 A4/.75 G#4/.25 A4/.5|B4/1 G#4/.5 E4/1 A4/.5', gsA, gsE2, gsB, gsE1, gsB, gsE2].join('|'), ch: '- Am G Am E Am G Am,E Am C G Am E C G Am,E Am' }),
};
