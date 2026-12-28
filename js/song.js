// Transforme les données brutes d'un fichier en morceau jouable : mains, mesures, temps, niveaux.

const LETTERS = 'FCGDAEB';
const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

// Orthographe d'une note selon l'armure (quinte la plus proche de la tonalité).
export function spell(midi, fifths = 0) {
  let p = (midi * 7) % 12;
  while (p > fifths + 8) p -= 12;
  while (p < fifths - 3) p += 12;
  const step = LETTERS[(((p + 1) % 7) + 7) % 7];
  return { step, alter: Math.floor((p + 1) / 7) };
}
export const nameFr = (n) => FR[n.step] + ACC[n.alter];
export function diatonic(n) {
  const oct = Math.floor((n.midi - n.alter - NAT[n.step]) / 12 + 0.01) - 1;
  return oct * 7 + 'CDEFGAB'.indexOf(n.step);
}

function splitHands(notes) {
  // une seule piste : on suit la position moyenne de chaque main
  let l = 48, r = 67;
  const s = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j < s.length && s[j].beat - s[i].beat < 0.03) j++;
    const g = s.slice(i, j).sort((a, b) => a.midi - b.midi);
    let best = 0, cost = Infinity;
    for (let k = 0; k <= g.length; k++) {
      let c = 0;
      g.forEach((n, x) => { c += Math.abs(n.midi - (x < k ? l : r)); });
      if (k > 1) c += Math.max(0, g[k - 1].midi - g[0].midi - 14) * 5;
      if (g.length - k > 1) c += Math.max(0, g[g.length - 1].midi - g[k].midi - 14) * 5;
      if (c < cost) { cost = c; best = k; }
    }
    g.forEach((n, x) => { n.hand = x < best ? 'L' : 'R'; });
    const mean = (a) => a.reduce((t, n) => t + n.midi, 0) / a.length;
    if (best) l = Math.min(60, l * 0.7 + mean(g.slice(0, best)) * 0.3);
    if (best < g.length) r = Math.max(60, r * 0.7 + mean(g.slice(best)) * 0.3);
    i = j;
  }
}

// Attribution par défaut : les deux pistes les plus fournies, la plus aiguë à droite.
export function defaultHands(raw) {
  const info = raw.tracks.map((t, i) => ({ i, n: t.notes.length, avg: t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length }));
  const out = raw.tracks.map(() => 'none');
  if (info.length === 1) return ['auto'];
  const [a, b] = [...info].sort((x, y) => y.n - x.n);
  out[a.i] = a.avg >= b.avg ? 'R' : 'L';
  out[b.i] = a.avg >= b.avg ? 'L' : 'R';
  return out;
}

function simplify(notes, level) {
  if (level === 'full') return notes;
  const keep = [];
  for (const hand of ['R', 'L']) {
    const groups = [];
    for (const n of notes.filter((x) => x.hand === hand)) {
      const g = groups[groups.length - 1];
      if (g && n.beat - g[0].beat < 0.06) g.push(n); else groups.push([n]);
    }
    let last = -9;
    for (const g of groups) {
      const s = [...g].sort((a, b) => (hand === 'R' ? b.midi - a.midi : a.midi - b.midi));
      const gap = g[0].beat - last;
      if (level === 'easy') {
        // main gauche : une basse par temps au plus ; main droite : la mélodie, sans les notes très rapides
        const onBeat = Math.abs(g[0].beat * 2 - Math.round(g[0].beat * 2)) < 0.06;
        if (hand === 'L' ? gap < 0.95 : gap < 0.45 && !(onBeat && gap > 0.2)) continue;
        keep.push(s[0]);
      } else {
        if (hand === 'L' && gap < 0.45) continue;
        keep.push(...s.slice(0, 2));
      }
      last = g[0].beat;
    }
  }
  return keep.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
}

export function buildSong(raw, { hands = defaultHands(raw), level = 'full' } = {}) {
  // carte des tempos
  const tempos = [{ beat: 0, spq: 0.5 }];
  for (const t of [...raw.tempos].sort((a, b) => a.beat - b.beat)) {
    if (t.beat - tempos[tempos.length - 1].beat < 1e-6) tempos[tempos.length - 1] = { ...t, beat: tempos[tempos.length - 1].beat };
    else tempos.push({ ...t });
  }
  tempos.forEach((t, i) => { t.sec = i ? tempos[i - 1].sec + (t.beat - tempos[i - 1].beat) * tempos[i - 1].spq : 0; });
  const seg = (v, k) => { let i = tempos.length - 1; while (i > 0 && tempos[i][k] > v) i--; return tempos[i]; };
  const toSec = (b) => { const t = seg(b, 'beat'); return t.sec + (b - t.beat) * t.spq; };
  const toBeat = (s) => { const t = seg(s, 'sec'); return t.beat + (s - t.sec) / t.spq; };

  let notes = [];
  raw.tracks.forEach((tr, i) => {
    const h = hands[i] ?? 'none';
    if (h === 'none') return;
    const copy = tr.notes.map((n) => ({ ...n, hand: h }));
    if (h === 'auto') splitHands(copy);
    notes.push(...copy);
  });
  notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  notes = notes.filter((n, i) => !notes.slice(Math.max(0, i - 12), i).some((o) => o.midi === n.midi && o.hand === n.hand && n.beat - o.beat < 0.03));
  const lastBeat = notes.reduce((a, n) => Math.max(a, n.beat + n.dur), 0);

  // mesures
  const at = (list, b, def) => { let r = def; for (const x of list) if (x.beat <= b + 0.02) r = x; return r; };
  const sigs = [...raw.timesigs].sort((a, b) => a.beat - b.beat), keys = [...raw.keysigs].sort((a, b) => a.beat - b.beat);
  const measures = [];
  for (let b = 0; b < lastBeat - 0.05 || !measures.length;) {
    const s = at(sigs, b, { num: 4, den: 4 });
    let len = s.num * 4 / s.den;
    const next = sigs.find((x) => x.beat > b + 0.05 && x.beat < b + len - 0.05);
    if (next) len = next.beat - b;
    measures.push({ i: measures.length, beat: b, len, t: toSec(b), num: s.num, den: s.den, fifths: at(keys, b, { fifths: 0 }).fifths });
    b += len;
  }
  const measureAt = (b) => { let lo = 0, hi = measures.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (measures[m].beat <= b + 0.02) lo = m; else hi = m - 1; } return lo; };

  // pédale : la note résonne jusqu'au relâchement
  const ped = [...raw.pedals].sort((a, b) => a.beat - b.beat);
  notes = simplify(notes, level);
  notes.forEach((n, id) => {
    n.id = id;
    n.m = measureAt(n.beat);
    if (!n.step) Object.assign(n, spell(n.midi, measures[n.m].fifths));
    n.d = diatonic(n);
    n.t = toSec(n.beat);
    n.end = toSec(n.beat + n.dur);
    const e = n.beat + n.dur;
    let on = false, off = null;
    for (const p of ped) { if (p.ch !== n.ch) continue; if (p.beat <= e) on = p.on; else if (on && !p.on) { off = p.beat; break; } else if (!on) break; }
    n.ring = on && off !== null ? toSec(off) : n.end;
  });

  // clics du métronome
  const clicks = [];
  for (const m of measures) {
    const u = beatUnit(m);
    for (let b = 0; b < m.len - 0.05; b += u) clicks.push({ t: toSec(m.beat + b), accent: b === 0 });
  }
  const end = measures[measures.length - 1];
  return { notes, measures, clicks, toSec, toBeat, measureAt, duration: toSec(end.beat + end.len), bpm: Math.round(60 / tempos[0].spq) };
}

export const beatUnit = (m) => (m.den >= 8 && m.num % 3 === 0 && m.num > 3 ? 12 / m.den : 4 / m.den);

// Regroupe les notes à jouer ensemble.
export function buildSteps(notes) {
  const steps = [];
  for (const n of notes) {
    const s = steps[steps.length - 1];
    if (s && n.t - s.t < 0.045) s.notes.push(n); else steps.push({ t: n.t, m: n.m, notes: [n] });
  }
  return steps;
}
