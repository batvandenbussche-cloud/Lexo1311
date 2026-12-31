// Transforme les données brutes d'un fichier en morceau jouable : mains, mesures, temps, niveaux.

const LETTERS = 'FCGDAEB';
const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

// Orthographe d'une note selon l'armure (quinte la plus proche de la tonalité).
export function spell(midi, fifths = 0, minor = false) {
  if (minor) fifths++; // en mineur, la sensible de la dominante est plus courante que la note baissée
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

// Un fichier MIDI range les notes par portée, pas par main. Quand une main devrait frapper
// plus d'une dixième, c'est que l'autre l'aide ou passe par-dessus (« L.H » sur la partition).
const REACH = 16, EASY = 12;
const span = (a) => { let lo = 999, hi = 0; for (const n of a) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); } return a.length ? hi - lo : 0; };
const mean = (a) => a.reduce((t, n) => t + n.midi, 0) / a.length;
const give = (n, to) => { n.staff = n.staff || n.hand; n.hand = to; if (n.staff === to) delete n.staff; };
const chordsOf = (notes) => { const out = []; for (const n of notes) { const g = out[out.length - 1]; if (g && n.beat - g.beat < 0.03) g.all.push(n); else out.push({ beat: n.beat, all: [n] }); } return out; };
const part = (g, h) => g.all.filter((n) => n.hand === h);
export function crossHands(notes) {
  const groups = chordsOf(notes);
  // notes que cette main vient de prendre et tient encore (une note plus ancienne reste à la pédale)
  const held = (i, h) => groups.slice(Math.max(0, i - 8), i).flatMap((x) => (groups[i].beat - x.beat < 0.9 ? part(x, h) : [])).filter((n) => n.beat + n.dur > groups[i].beat + 0.06);
  groups.forEach((g, i) => {
    for (const hand of ['R', 'L']) {
      const s = part(g, hand).sort((a, b) => a.midi - b.midi), wide = span(s);
      if (wide <= EASY + 2) continue;
      const must = wide > REACH, to = hand === 'R' ? 'L' : 'R', struck = part(g, to), busy = held(i, to);
      // où passe la ligne d'une main, juste avant et juste après
      const near = (h) => { const out = []; for (const d of [-1, 1]) for (let k = i + d; groups[k] && Math.abs(groups[k].beat - g.beat) < 4; k += d) { const p = part(groups[k], h); if (p.length) { out.push([p, 1 / Math.max(0.1, Math.abs(groups[k].beat - g.beat))]); break; } } return out; };
      const away = (a, h) => { let t = 0, w = 0; for (const [p, q] of near(h)) { t += q * Math.min(...a.flatMap((x) => p.map((y) => Math.abs(x.midi - y.midi)))); w += q; } return w ? t / w : 0; };
      let best = null;
      for (let k = 1; k < s.length; k++) for (const [stay, move] of [[s.slice(0, k), s.slice(k)], [s.slice(k), s.slice(0, k)]]) {
        const crossing = (hand === 'R') === (mean(move) > mean(stay)), limit = must ? REACH : EASY;
        if (span(stay) > limit || span([...move, ...struck, ...busy]) > limit) continue;
        // une basse lointaine s'arpège : l'autre main n'a pas à plonger sous le clavier
        if (hand === 'L' && crossing && away(move, to) > 20) continue;
        // une dixième reste jouable : on ne la partage que si c'est vraiment plus simple
        if (!must && (crossing || away(move, to) > 9)) continue;
        const cost = away(stay, hand) + (crossing ? 5 : 0) - (s[k].midi - s[k - 1].midi) * 0.5 + (struck.length && crossing ? 20 : 0);
        if (!best || cost < best.cost) best = { cost, move };
      }
      if (best) for (const n of best.move) give(n, to);
    }
  });
  // une même touche ne passe pas d'une main à l'autre puis revient, si la main qui la jouait peut la garder
  groups.forEach((g, i) => {
    for (const n of g.all) {
      const other = n.hand === 'R' ? 'L' : 'R';
      const same = (d, max) => { for (let k = i + d; groups[k] && Math.abs(groups[k].beat - g.beat) <= max; k += d) { const x = groups[k].all.find((y) => y.midi === n.midi); if (x) return x; } return null; };
      const before = same(-1, 1), after = same(1, 1);
      if (!before || !after || before.hand !== other || after.hand !== other) continue;
      if (after.beat - before.beat > 1.3 || span([n, ...part(g, other)]) > EASY) continue;
      if (held(i, other).some((x) => Math.abs(x.midi - n.midi) > EASY)) continue;
      give(n, other);
    }
  });
  return notes;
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

// --- morceaux écrits à l'écoute ---
// Avec la pédale, une note sonne longtemps après que le doigt a quitté la touche. À l'écran, les doigts se relèvent :
// une main ne tient que ce qu'elle peut tenir, une octave et quatre notes. Le son, lui, dure comme il a été entendu
const HOLD = 12, FINGERS = 4;
function lift(notes) {
  for (const hand of ['R', 'L']) {
    let down = [];
    for (const n of notes) {
      if (n.hand !== hand) continue;
      n.rings ??= n.dur; n.dur = n.rings;
      down = down.filter((x) => x.beat + x.dur > n.beat + 0.02);
      const at = (x) => n.beat - x.beat < 0.03; // frappées ensemble : elles restent ensemble
      while (down.some((x) => !at(x)) && (span([...down, n]) > HOLD || down.length >= FINGERS)) {
        const far = down.filter((x) => !at(x)).sort((a, b) => Math.abs(b.midi - n.midi) - Math.abs(a.midi - n.midi) || a.beat - b.beat)[0];
        far.dur = n.beat - far.beat; down.splice(down.indexOf(far), 1);
      }
      down.push(n);
    }
  }
  return notes;
}
// Alléger un morceau entendu, main par main : ce qui compte n'est pas le nombre de notes, mais ce qu'une main peut faire à cette allure.
// Tout l'air reste, toutes les basses aussi. L'accompagnement suit la même règle tant que l'allure ne change pas : il ne disparaît jamais par endroits
const LIGHT = { medium: { R: 0.13, L: 0.285, two: 0.24, three: 0.55 }, easy: { R: 0.22, L: 0.5, two: 0.9, three: 9 } };
function lighten(notes, toSec, level) {
  const K = LIGHT[level], out = [], sec = new Map(notes.map((n) => [n, toSec(n.beat)]));
  const lows = notes.filter((n) => n.midi < 55), deep = (n) => n.midi < 55 && !lows.some((o) => o.midi < n.midi - 2 && Math.abs(sec.get(o) - sec.get(n)) < 0.35);
  const right = notes.filter((n) => n.hand === 'R'), hits = notes.filter((n) => n.hand === 'L' && deep(n)).map((n) => sec.get(n));
  for (const hand of ['R', 'L']) {
    const G = []; for (const n of notes) if (n.hand === hand) { const t = sec.get(n), g = G[G.length - 1]; if (g && t - g.t < 0.045) g.all.push(n); else G.push({ t, all: [n] }); }
    for (const g of G) g.high = Math.max(...g.all.map((n) => n.midi));
    // l'allure de cette main autour de chaque attaque
    G.forEach((g, i) => { const d = []; for (let k = i - 6; k < i + 6; k++) if (G[k] && G[k + 1] && Math.abs(G[k].t - g.t) < 1.6) d.push(G[k + 1].t - G[k].t); g.pace = d.length ? d.sort((x, y) => x - y)[d.length >> 1] : 1; });
    let last = null, twice = -9; const struck = new Map();
    for (const g of G) {
      // l'air passe parfois à la main gauche, quand la droite se tait
      const sings = hand === 'L' && !right.some((n) => Math.abs(sec.get(n) - g.t) < 0.45) && g.high >= 60, s = g.all.sort((x, y) => (hand === 'R' || sings ? y.midi - x.midi : x.midi - y.midi)), key = s[0], bass = hand === 'L' ? deep(key) : hits.some((t) => Math.abs(t - g.t) < 0.05), gap = last ? g.t - last.t : 9;
      // trop vite pour cette main : une attaque sur deux, ou sur trois, sauf les vraies basses. L'allure est celle de tout le passage, donc rien ne va et vient
      const skip = Math.ceil(K[hand] / g.pace - 1e-6), wait = skip > 1 ? (skip - 0.5) * g.pace : 0.6 * Math.min(g.pace, K[hand] * 1.2);
      if (gap < wait && !(hand === 'L' && bass && !last.bass && gap > 0.12)) continue;
      // sous l'air, une note de remplissage trop loin pour revenir à temps
      if (hand === 'R' && G.some((o) => Math.abs(o.t - g.t) < 0.36 && Math.abs(o.t - g.t) > 0.05 && o.high > key.midi + 12)) continue;
      // une même touche qui tremble plus vite qu'un doigt
      if (g.t - (struck.get(key.midi) ?? -9) < 0.2) continue;
      const room = g.pace >= K.three ? 3 : g.pace >= K.two || (bass && g.t - twice > 0.55 && level !== 'easy') ? 2 : 1, more = s.slice(1).filter((n) => Math.abs(n.midi - key.midi) <= 12 && Math.abs(n.midi - key.midi) > 2).sort((x, y) => y.vel - x.vel).slice(0, room - 1);
      if (more.length) twice = g.t;
      // une basse doublée à l'octave : la plus forte des deux suffit, sauf quand la main a le temps
      if (hand === 'L' && more.length && more[0].midi - key.midi === 12 && room < 3) { out.push(more[0].vel > key.vel ? more[0] : key); struck.set(key.midi, g.t); last = { t: g.t, bass }; continue; }
      for (const n of [key, ...more]) { out.push(n); struck.set(n.midi, g.t); }
      last = { t: g.t, bass };
    }
  }
  return out;
}

// dans la version allégée, une main ne s'étire jamais au-delà d'une neuvième : la note du dehors reste, celles d'en face s'en vont
function near(notes) {
  const off = new Set();
  for (const g of chordsOf(notes)) for (const h of ['R', 'L']) { const p = part(g, h), key = h === 'R' ? Math.max(...p.map((n) => n.midi)) : Math.min(...p.map((n) => n.midi)); for (const n of p) if (Math.abs(n.midi - key) > HOLD + 2) off.add(n); }
  return off.size ? notes.filter((n) => !off.has(n)) : notes;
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

// plus de 4,5 notes par seconde : trop chargé pour apprendre, la version allégée s'ouvre d'abord
export const crowded = (raw) => { const s = buildSong({ ...raw, heard: true }); return s.notes.length > 40 && s.notes.length / Math.max(1, s.notes[s.notes.length - 1].t - s.notes[0].t) > 4.5; };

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
    let copy = tr.notes.map((n) => ({ ...n, hand: h }));
    if (h === 'auto') splitHands(copy);
    if (raw.heard && level !== 'full') copy = lighten(copy.sort((a, b) => a.beat - b.beat || a.midi - b.midi), toSec, level);
    notes.push(...copy);
  });
  notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  notes = notes.filter((n, i) => !notes.slice(Math.max(0, i - 12), i).some((o) => o.midi === n.midi && o.hand === n.hand && n.beat - o.beat < 0.03));
  if (raw.heard) lift(notes);
  if (!raw.sure) crossHands(notes);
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
    // mesures imposées par la partition (levée, cadence libre)
    const bar = raw.bars && raw.bars.find((x) => x > b + 0.05);
    if (bar) len = bar - b;
    measures.push({ i: measures.length, beat: b, len, t: toSec(b), num: s.num, den: s.den, fifths: at(keys, b, { fifths: 0 }).fifths });
    b += len;
  }
  const measureAt = (b) => { let lo = 0, hi = measures.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (measures[m].beat <= b + 0.02) lo = m; else hi = m - 1; } return lo; };

  // pédale : la note résonne jusqu'au relâchement
  const ped = [...raw.pedals].sort((a, b) => a.beat - b.beat);
  // le fichier ne dit pas si c'est en mineur : une partie (même armure) qui finit sur la basse de son relatif mineur l'est.
  // C'est ce qui fait écrire Ré♯, et non Mi♭, dans la Lettre à Élise
  const minor = new Set();
  for (let a = 0, b; a < measures.length; a = b) {
    for (b = a + 1; b < measures.length && measures[b].fifths === measures[a].fifths;) b++;
    const end = measures[b - 1], until = end.beat + end.len - 0.02, part = notes.filter((n) => n.beat >= measures[a].beat - 0.02 && n.beat < until);
    const last = part.length ? part[part.length - 1].beat : 0, low = Math.min(...part.filter((n) => n.beat >= last - 2).map((n) => n.midi));
    if ((((low - 9 - measures[a].fifths * 7) % 12) + 12) % 12 === 0) for (let m = a; m < b; m++) minor.add(m);
  }
  if (!raw.heard) notes = simplify(notes, level);
  if (raw.heard) { if (level !== 'full') notes = near(notes); lift(notes); }
  notes.forEach((n, id) => {
    n.id = id;
    if (level !== 'full') delete n.f0;
    n.m = measureAt(n.beat);
    if (!n.step) {
      const f = measures[n.m].fifths, x = spell(n.midi, f, raw.minor || minor.has(n.m));
      Object.assign(n, x.alter === 2 && !raw.minor ? spell(n.midi, f) : x); // Sol plutôt que Fa double dièse
    }
    n.d = diatonic(n);
    n.t = toSec(n.beat);
    n.end = toSec(n.beat + n.dur);
    const late = raw.heard && n.real !== undefined ? toSec(n.real) - n.t : 0;
    if (late && Math.abs(late) < 0.25) n.at = n.t + Math.max(-0.12, Math.min(0.12, late)); // l'instant vraiment entendu, avant la mise en mesure
    const e = n.beat + n.dur;
    let on = false, off = null;
    for (const p of ped) { if (p.ch !== n.ch) continue; if (p.beat <= e) on = p.on; else if (on && !p.on) { off = p.beat; break; } else if (!on) break; }
    n.ring = on && off !== null ? toSec(off) : n.rings ? toSec(n.beat + n.rings) : n.end;
  });

  // clics du métronome
  const end = measures[measures.length - 1], bpm = mainTempo(tempos, end.beat + end.len);
  // ce que bat le métronome : jamais plus lent qu'une pulsation toutes les 1,3 s
  const pulse = (m) => { const u = beatUnit(m); return u * 60 / bpm <= 1.3 ? u : u === 1.5 ? 0.5 : u / 2; };
  const clicks = [];
  for (const m of measures) {
    const u = pulse(m);
    for (let b = 0; b < m.len - 0.05; b += u) clicks.push({ t: toSec(m.beat + b), gap: toSec(m.beat + b + u) - toSec(m.beat + b), split: u === 1.5 ? 3 : 2, accent: b === 0 });
  }
  const nuanced = !!raw.heard || shape(notes, measures);
  if (raw.heard && notes.length) touch(notes);
  return { notes, measures, clicks, pulse, toSec, toBeat, measureAt, duration: toSec(end.beat + end.len), bpm, nuanced };
}

// Un morceau écrit à l'écoute garde le toucher du pianiste : l'accompagnement reste loin derrière la mélodie, et les aigus sont plus fins.
// Sans cela, une note à peine effleurée s'entend autant que les autres, comme une fausse note
function touch(notes) {
  const v = notes.map((n) => n.vel).sort((a, b) => a - b), top = Math.max(40, v[Math.floor(v.length * 0.9)]);
  for (const n of notes) n.amp = Math.max(0.03, Math.min(1, 0.85 * (n.vel / top) ** 1.7 * 10 ** (-0.075 * Math.max(-2, (n.midi - 64) / 12))));
}

// Beaucoup de fichiers donnent la même force à toutes les notes : à l'écoute, c'est mécanique. On fait alors chanter la mélodie au-dessus
// de l'accompagnement, un peu plus fort quand elle monte. Rend vrai si le fichier avait déjà ses nuances, et n'y touche pas
function shape(notes, measures) {
  const count = new Map();
  for (const n of notes) count.set(n.vel, (count.get(n.vel) || 0) + 1);
  if (count.size > 3 && Math.max(...count.values()) < notes.length * 0.8) return true;
  const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || 80, R = notes.filter((n) => n.hand === 'R'), sung = [];
  const over = (n, k, d) => { for (let i = k + d; R[i] && Math.abs(R[i].beat - n.beat) < 8 && Math.abs(i - k) < 24; i += d) if (R[i].midi > n.midi && (d < 0 ? R[i].beat + R[i].dur > n.beat + 0.05 : R[i].beat - n.beat < 0.04)) return true; return false; };
  R.forEach((n, k) => { if (!over(n, k, -1) && !over(n, k, 1)) sung.push(n); });
  const lead = new Set(sung), alone = new Set(measures.filter((m) => !notes.some((n) => n.hand === 'R' && n.beat < m.beat + m.len - 0.02 && n.beat + n.dur > m.beat + 0.05)).map((m) => m.i));
  const accent = (n) => { const m = measures[n.m], q = n.beat - m.beat, u = beatUnit(m); return q < 0.04 ? 4 : Math.abs(q / u - Math.round(q / u)) < 0.04 ? 1 : -2; };
  const hill = new Map(sung.map((n, i) => { const l = sung.slice(Math.max(0, i - 8), i + 9), mid = l.reduce((a, x) => a + x.midi, 0) / l.length; return [n, Math.max(-9, Math.min(9, (n.midi - mid) * 0.9))]; }));
  for (const n of notes) {
    const written = Math.max(-14, Math.min(14, (n.vel - usual) * 0.5)); // les rares accents du fichier restent
    n.vel = Math.round(Math.max(30, Math.min(112, (lead.has(n) ? 82 + hill.get(n) : n.hand === 'R' ? 64 : alone.has(n.m) ? 74 : 58) + accent(n) + written)));
  }
  return false;
}

// tempo principal : celui qui dure le plus longtemps
function mainTempo(tempos, end) {
  const sum = new Map();
  tempos.forEach((t, i) => { const v = Math.round(60 / t.spq), z = tempos[i + 1] ? tempos[i + 1].beat : end; sum.set(v, (sum.get(v) || 0) + (z - t.beat) * t.spq); });
  return [...sum].sort((a, b) => b[1] - a[1])[0][0];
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
