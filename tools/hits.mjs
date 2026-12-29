// Airs que tout le monde connaît, du domaine public, arrangés pour l'application.
// Chaque partie reprend l'air avec un accompagnement un peu plus riche.
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('note ' + s); return N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
// basse, quinte, puis les trois notes de l'accord
const CH = {
  Am: [45, 40, 52, 57, 60], E7: [40, 47, 50, 56, 59], Dm: [38, 45, 50, 53, 57], C: [48, 43, 52, 55, 60], C7: [48, 43, 52, 58, 60], G7: [43, 50, 53, 55, 59],
  G: [43, 50, 50, 55, 59], F: [41, 48, 53, 57, 60], D7: [50, 45, 54, 57, 60], A7: [45, 40, 49, 55, 57],
};

function hit({ num, bpm, fifths = 0, parts, end }) {
  const R = [], L = []; let at = 0;
  const put = (H, beat, dur, m, vel) => H.push({ beat, dur: dur * 0.95, midi: m, vel, ch: 0 });
  parts.forEach(({ mel, ch, left, right = 'seul', up = 0, vel = 82 }) => {
    const bars = mel.split('|'), chords = ch.trim().split(/\s+/);
    if (bars.length !== chords.length) throw new Error(`${bars.length} mesures, ${chords.length} accords`);
    bars.forEach((bar, i) => {
      const cs = chords[i].split(',').map((c) => CH[c]), half = num / cs.length, chord = (b) => cs[Math.min(cs.length - 1, Math.floor(b / half + 1e-6))];
      let b = 0;
      for (const x of bar.trim().split(/\s+/)) {
        const [n, d = '1'] = x.split('/');
        if (n !== 'r') {
          const m = midi(n) + up; put(R, at + b, +d, m, vel);
          if (right === 'octaves' && +d >= 0.5) put(R, at + b, +d, m + 12, vel - 6);
          if (right === 'accords' && cs[0] && b % 2 === 0 && +d >= 1) { const t = Array.from({ length: 6 }, (_, k) => m - 3 - k).find((p) => p > 61 && chord(b).some((q) => (q - p) % 12 === 0)); if (t) put(R, at + b, +d, t, vel - 14); }
        }
        b += +d;
      }
      if (Math.abs(b - num) > 1e-6) throw new Error(`mesure ${i + 1} : ${b} temps au lieu de ${num} (${bar})`);
      if (!cs[0]) { at += num; return; }
      const p = (o, d, ms, v) => [ms].flat().forEach((m) => put(L, at + o, d, m, v));
      cs.forEach((t, k) => {
        const o = k * half, n = half;
        if (left === 'tenu') p(o, n, [t[0], t[0] + (t[0] < 48 ? 7 : 4)], 58);
        else if (left === 'pompe') for (let q = 0; q < n; q += 2) { p(o + q, 1, t[(q / 2) % 2], 66); p(o + q + 1, 1, [t[2], t[3], t[4]].slice(n === 2 && num === 2 ? 1 : 0), 54); }
        else if (left === 'vite') for (let q = 0; q < n; q++) { p(o + q, 0.5, t[q % 2], 68); p(o + q + 0.5, 0.5, [t[3], t[4]], 56); }
        else if (left === 'marche') { const w = [t[0], t[2], t[3], t[4], t[3], t[2], t[1] > t[0] ? t[1] : t[2], t[2]]; for (let q = 0; q < n * 2; q++) p(o + q / 2, 0.5, w[q], q ? 58 : 68); }
        else if (left === 'valse') { p(o, 1, t[0], 64); p(o + 1, 1, [t[2], t[3]], 52); p(o + 2, 1, [t[2], t[3]], 50); }
        else if (left === 'harpe') { const w = [t[0], t[0] < 48 ? t[0] + 7 : t[2], t[3], t[4], t[3], t[2]]; for (let q = 0; q < 6; q++) p(o + q / 2, 0.5, w[q], q ? 54 : 64); }
        else throw new Error('accompagnement ' + left);
      });
      at += num;
    });
  });
  put(R, at, num, midi(end[0]), 84); for (const m of end.slice(2)) put(R, at, num, midi(m), 74); for (const m of CH[end[1]].slice(0, 1)) { put(L, at, num, m, 70); put(L, at, num, m + 7, 60); }
  return { tracks: [{ name: 'up', notes: R }, { name: 'down', notes: L }], tempos: [{ beat: 0, spq: 60 / bpm }], timesigs: [{ beat: 0, num, den: 4 }], keysigs: [{ beat: 0, fifths }], pedals: [] };
}

const bella = 'C5/.5 A4/2 E4/.5 A4/.5 B4/.5|C5/.5 A4/2 E4/.5 A4/.5 B4/.5|C5 B4/.5 A4/.5 C5 B4/.5 A4/.5|E5 E5 E5/.5 E5/.5 D5/.5 E5/.5|F5/.5 F5/2 F5/.5 E5/.5 D5/.5|F5/.5 E5/2 E5/.5 D5/.5 C5/.5|B4 E5 C5 B4|', bellaCh = 'Am Am Am Am,A7 Dm Am E7 Am';
const again = 'A4/2.5 E4/.5 A4/.5 B4/.5';
const koroA = 'E5 B4/.5 C5/.5 D5 C5/.5 B4/.5|A4 A4/.5 C5/.5 E5 D5/.5 C5/.5|B4/1.5 C5/.5 D5 E5|C5 A4 A4/2', koroB = 'r/.5 D5 F5/.5 A5 G5/.5 F5/.5|E5/1.5 C5/.5 E5 D5/.5 C5/.5|B4 B4/.5 C5/.5 D5 E5|C5 A4 A4/2';
const koroAc = 'E7 Am E7 Am', koroBc = 'Dm Am E7 Am';
const cucu = 'C5/1.5 E5 G4/.5 G4/.5 G4/.5|C5/1.5 E5/2.5|r C5/.5 C5/.5 B4/.5 B4/.5 A4/.5 A4/.5|G4/2.5 G4/.5 G4/.5 G4/.5|B4/1.5 D5 G4/.5 G4/.5 G4/.5|B4/1.5 D5/2.5|r G5/.5 A5/.5 G5/.5 F5/.5 E5/.5 D5/.5|', cucuCh = 'C C C,G7 G7 G7 G7 G7 C';
const saints = 'G5/4|r C5 E5 F5|G5/4|r C5 E5 F5|G5/2 E5/2|C5/2 E5/2|D5/4|r E5 E5 D5|C5/3 C5|E5/2 G5 G5|F5/2 E5 F5|G5/2 E5/2|C5/2 D5/2|', saintsCh = 'C C C C C C G7 G7 C C7 F C G7';
const jingle = 'E5 E5 E5/2|E5 E5 E5/2|E5 G5 C5/1.5 D5/.5|E5/4|F5 F5 F5/1.5 F5/.5|F5 E5 E5 E5/.5 E5/.5|', j1 = 'E5 D5 D5 E5|D5/2 G5/2|', j2 = 'G5 G5 F5 D5|', jCh = 'C C C C F C D7 G7', jCh2 = 'C C C C F C G7';
const sleigh = 'G4 E5 D5 C5|G4/3 G4/.5 G4/.5|G4 E5 D5 C5|A4/4|A4 F5 E5 D5|B4/4|G5 G5 F5 D5|E5/4|G4 E5 D5 C5|G4/4|G4 E5 D5 C5|A4/4|A4 F5 E5 D5|G5 G5 G5 G5|A5 G5 F5 D5|C5/2 G5/2|', sleighCh = 'C C C F F G7 G7 C C C C F F G7 G7 C';
const can = 'C5/2|D5/.5 F5/.5 E5/.5 D5/.5|G5 G5|G5/.5 A5/.5 E5/.5 F5/.5|D5 D5|D5/.5 F5/.5 E5/.5 D5/.5|C5/.5 C6/.5 B5/.5 A5/.5|G5/.5 F5/.5 E5/.5 D5/.5', canCh = 'C G7 C C G7 G7 C G7';
const fair = 'D5/2 D5|A5/2 A5|E5/1.5 F5/.5 E5|D5/3|r A5 C6|D6/2 C6|A5 B5 G5|A5/3|r/2 D6|D6/2 D6|C6/2 A5|A5 G5 F5|E5 C5/2|C5/3|D5/2 A5|G5/2 F5|E5 D5 C5|D5/3', fairCh = 'Dm Dm C Dm Dm Dm G Dm Dm Dm F F C C Dm C C Dm';

export const HITS = {
  'bella-ciao': hit({ num: 4, bpm: 112, parts: [{ mel: 'r/2.5 E4/.5 A4/.5 B4/.5', ch: '-' }, { mel: bella + again, ch: bellaCh, left: 'tenu', vel: 74 }, { mel: bella + again, ch: bellaCh, left: 'pompe', right: 'accords' }, { mel: bella + again, ch: bellaCh, left: 'marche', right: 'octaves', vel: 90 }, { mel: bella.slice(0, -1), ch: 'Am Am Am Am,A7 Dm Am E7', left: 'pompe', right: 'octaves', vel: 94 }], end: ['A5', 'Am', 'C5', 'E5'] }),
  korobeiniki: hit({ num: 4, bpm: 138, parts: [{ mel: koroA, ch: koroAc, left: 'tenu', vel: 72 }, { mel: koroB, ch: koroBc, left: 'tenu', vel: 76 }, { mel: koroA, ch: koroAc, left: 'pompe', right: 'accords' }, { mel: koroB, ch: koroBc, left: 'pompe', right: 'accords' }, { mel: koroA, ch: koroAc, left: 'marche' }, { mel: koroB, ch: koroBc, left: 'marche' }, { mel: koroA, ch: koroAc, left: 'vite', right: 'octaves', vel: 92 }, { mel: koroB, ch: koroBc, left: 'vite', right: 'octaves', vel: 94 }], end: ['A5', 'Am', 'C5', 'E5'] }),
  cucaracha: hit({ num: 4, bpm: 126, parts: [{ mel: 'r/2.5 G4/.5 G4/.5 G4/.5', ch: '-' }, { mel: cucu + 'C5/2.5 G4/.5 G4/.5 G4/.5', ch: cucuCh, left: 'pompe' }, { mel: cucu + 'C5/2.5 G4/.5 G4/.5 G4/.5', ch: cucuCh, left: 'marche', right: 'accords' }, { mel: cucu.slice(0, -1), ch: 'C C C,G7 G7 G7 G7 G7', left: 'pompe', right: 'octaves', vel: 92 }], end: ['C6', 'C', 'E5', 'G5'] }),
  saints: hit({ num: 4, bpm: 176, parts: [{ mel: 'r C5 E5 F5', ch: '-' }, { mel: saints + 'C5/4|r C5 E5 F5', ch: saintsCh + ' C C', left: 'pompe' }, { mel: saints + 'C5/4|r C5 E5 F5', ch: saintsCh + ' C C', left: 'marche', right: 'accords' }, { mel: saints.slice(0, -1), ch: saintsCh, left: 'pompe', right: 'octaves', vel: 92 }], end: ['C6', 'C', 'E5', 'G5'] }),
  'vive-le-vent': hit({ num: 4, bpm: 184, parts: [{ mel: jingle + j1.slice(0, -1), ch: jCh, left: 'pompe' }, { mel: jingle + j2 + 'C5/4', ch: jCh2 + ' C', left: 'pompe' }, { mel: sleigh.slice(0, -1), ch: sleighCh, left: 'marche', vel: 76 }, { mel: jingle + j1.slice(0, -1), ch: jCh, left: 'pompe', right: 'octaves', vel: 90 }, { mel: (jingle + j2).slice(0, -1), ch: jCh2, left: 'marche', right: 'octaves', vel: 94 }], end: ['C6', 'C', 'E5', 'G5'] }),
  cancan: hit({ num: 2, bpm: 132, parts: [{ mel: can, ch: canCh, left: 'tenu', vel: 72 }, { mel: can, ch: canCh, left: 'pompe', vel: 80 }, { mel: can, ch: canCh, left: 'vite', right: 'accords', vel: 84 }, { mel: can, ch: canCh, left: 'vite', up: 12, vel: 86 }, { mel: can, ch: canCh, left: 'vite', right: 'octaves', vel: 94 }], end: ['C6', 'C', 'E5', 'G5'] }),
  scarborough: hit({ num: 3, bpm: 116, fifths: 0, parts: [{ mel: fair, ch: fairCh, left: 'valse', vel: 72 }, { mel: fair, ch: fairCh, left: 'harpe', right: 'accords', vel: 78 }], end: ['D5', 'Dm', 'F5', 'A5'] }),
};
