// Le parcours débutant, sans rien d'affiché : lire les airs de lessons.js, corriger les exercices de touches, et savoir où la personne en est.
import { LESSONS } from './lessons.js';

const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, WHITE = [0, 2, 4, 5, 7, 9, 11];
const NOMS = ['Do', 'Do dièse', 'Ré', 'Mi bémol', 'Mi', 'Fa', 'Fa dièse', 'Sol', 'Sol dièse', 'La', 'Si bémol', 'Si'];
export const named = (m) => NOMS[m % 12];
export const isWhite = (m) => WHITE.includes(m % 12);
// le rang d'une touche blanche, et la touche blanche à k rangs d'une autre
export const rank = (m) => Math.floor(m / 12) * 7 + WHITE.filter((w) => w <= m % 12).length - 1;
export const white = (m, k) => { const i = rank(m) + k, o = Math.floor(i / 7); return o * 12 + WHITE[i - o * 7]; };
export function pitch(s) {
  const x = /^([a-g])([#b]?)(\d)$/.exec(s);
  if (!x) throw new Error(`note inconnue : ${s}`);
  return 12 * (+x[3] + 1) + STEP[x[1]] + (x[2] === '#' ? 1 : x[2] === 'b' ? -1 : 0);
}
export const pitches = (s) => s.split(' ').map((t) => t.split('+').map((x) => pitch(x.split(/[:/]/)[0])));

// Un air écrit en lettres : ses notes, en temps. pos : la touche du premier doigt de la main (le pouce à droite, le petit doigt à gauche)
export function tune(text, { unit = 1, pos = null, hand = 'R', triad = false } = {}) {
  const notes = [], bars = [], base = pos ? pitch(pos) : 0;
  const place = (m) => { const d = base && isWhite(m) ? rank(m) - rank(base) : -1; return d < 0 || d > 4 ? 0 : hand === 'L' ? 5 - d : d + 1; };
  let b = 0, bar = 0;
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '|') { bars.push(b - bar); bar = b; continue; }
    const got = [];
    let dur = 1;
    for (const p of tok.split('+')) {
      const x = /^(r|[a-g][#b]?\d)((?:[:/][\d.]+)*)$/.exec(p);
      if (!x) throw new Error(`air illisible : ${tok}`);
      let f = 0;
      for (const y of x[2].match(/[:/][\d.]+/g) || []) if (y[0] === ':') dur = +y.slice(1); else f = +y.slice(1);
      if (x[1] !== 'r') got.push([pitch(x[1]), f]);
    }
    got.forEach(([midi, f], i) => notes.push({ beat: b * unit, dur: dur * unit, midi, f: f || (triad && got.length === 3 ? [1, 3, 5][i] : 0) || place(midi) }));
    b += dur;
  }
  bars.push(b - bar);
  return { notes, beats: b * unit, bars };
}

// la petite mélodie d'une étape, écrite comme n'importe quel morceau
export function toRaw(step) {
  const unit = step.half ? 0.5 : 1, lay = (t, o) => (t ? tune(t, { unit, ...o }).notes.map(({ f, ...n }) => ({ ...n, vel: 80, ch: 0, ...(f ? { f0: f } : {}) })) : []);
  return {
    sure: true, pedals: [], keysigs: [{ beat: 0, fifths: 0 }], tempos: [{ beat: 0, spq: 60 / (step.bpm || 90) }], timesigs: [{ beat: 0, num: (step.num || 4) * unit, den: 4 }],
    tracks: [{ name: 'Main droite', notes: lay(step.r, { pos: step.pos, triad: step.triad }) }, { name: 'Main gauche', notes: lay(step.l, { pos: step.posL, hand: 'L' }) }],
  };
}
export const handsOf = (step) => (step.r && step.l ? 'both' : step.l ? 'L' : 'R');

// L'accompagnement que l'application joue avec la personne, sous sa mélodie. Pour chaque accord : la basse et sa quinte, trois notes tenues, et l'arpège
const CHORDS = {
  C: { bass: [36, 43], hold: [48, 52, 55], arp: [36, 43, 48, 52, 55, 52, 48, 43] }, G: { bass: [43, 38], hold: [47, 50, 55], arp: [43, 47, 50, 55, 59, 55, 50, 47] },
  F: { bass: [41, 36], hold: [48, 53, 57], arp: [41, 45, 48, 53, 57, 53, 48, 45] }, Am: { bass: [45, 40], hold: [48, 52, 57], arp: [45, 48, 52, 57, 60, 57, 52, 48] },
};
export function duo(step) {
  if (!step.duo) return [];
  const unit = step.half ? 0.5 : 1, num = step.num || 4;
  if (!step.style) return tune(step.duo, { unit }).notes.map(({ f, ...n }) => ({ ...n, vel: 62 }));
  const out = [], add = (beat, dur, midi, vel) => out.push({ beat, dur, midi, vel });
  step.duo.split('|').forEach((bar, i) => {
    const l = bar.trim().split(/\s+/), len = num / l.length;
    l.forEach((name, j) => {
      const c = CHORDS[name], b = i * num + j * len;
      if (!c) throw new Error(`accord inconnu : ${name}`);
      if (step.style === 'arp') for (let q = 0; q < len * 2; q++) add(b + q / 2, 1, c.arp[q % 8], q ? 40 : 54);
      else if (step.style === 'bloc') { add(b, len, c.bass[0], 54); for (const m of c.hold) add(b, len, m, 38); }
      else for (let q = 0; q < len; q++) { const low = num === 3 ? q === 0 : q % 2 === 0; if (low) add(b + q, 0.9, c.bass[num === 3 ? i % 2 : (q / 2) % 2], 54); else for (const m of c.hold) add(b + q, 0.45, m, 38); }
    });
  });
  return out;
}

// --- Les exercices de touches. Rien n'est chronométré : on répond à chaque touche jouée.
const OCTAVES = (m) => Array.from({ length: 9 }, (_, i) => (m % 12) + 12 * (i + 1)).filter((x) => x >= 21 && x <= 108);
const DOWN = 'Va plus à gauche.', UP = 'Va plus à droite.', LIGHT = 'La touche s’allume, joue-la.', ELSE = 'Un autre, ailleurs sur le clavier.';
const pack = (m) => ([1, 3].includes(m % 12) ? 2 : isWhite(m) ? 0 : 3);
const family = (m) => { const o = m - (m % 12); return pack(m) === 2 ? [o + 1, o + 3] : [o + 6, o + 8, o + 10]; };

// n notes au hasard : chacune passe avant qu'une autre revienne, et jamais deux fois de suite la même
export function draw(set, n, rnd = Math.random) {
  const out = [];
  let bag = [];
  while (out.length < n) {
    if (!bag.length) { bag = [...set]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag.length > 1 && bag[0] === out[out.length - 1]) bag.push(bag.shift()); }
    out.push(bag.shift());
  }
  return out;
}

export class Quiz {
  // avoid : les touches de l'étape d'avant, quand on en veut d'autres. lo, hi : les touches dessinées. screen : la personne joue dessus, sans piano
  constructor(step, { avoid = [], lo = 21, hi = 108, screen = false, rnd = Math.random } = {}) {
    this.step = step; this.avoid = new Set(step.other ? avoid : []); this.lo = lo; this.hi = hi; this.screen = screen;
    this.list = step.k === 'lis' ? draw(pitches(step.set).flat(), step.n, rnd).map((m) => [m]) : step.want ? pitches(step.want) : [];
    this.i = 0; this.err = 0; this.helped = false; this.told = false;
    this.run = [];     // ce qui est déjà bon dans la réponse en cours : [touche, instant]
    this.used = [];    // toutes les bonnes touches
    this.marks = [];   // [clé, trouvé du premier coup], pour savoir quelles notes revoir
    this.over = false;
  }
  get free() { return !this.list.length; }
  get target() { return this.list[this.i] || null; }
  get size() { return this.step.walk ? Math.abs(this.step.walk) : this.step.group || this.list.length || 1; }
  get at() { return this.over ? this.size : this.free ? this.run.length : this.i; }
  // la phrase qui demande la note, une par une
  get ask() { return this.step.ask && this.target ? `Joue un ${named(this.target[0])}.` : null; }

  // les notes que le micro doit guetter ; vide quand n'importe laquelle peut convenir
  expected() {
    const t = this.target;
    if (this.over || !t) return [];
    if (t.length > 1) return t.filter((m) => !this.run.some((x) => x[0] === m));
    return this.step.any ? OCTAVES(t[0]) : t;
  }
  // les touches à allumer : quand c'est demandé, ou après deux erreurs, ou quand la personne cherche depuis longtemps
  lit() {
    if (this.over || !(this.helped || this.step.show === 'lit')) return [];
    const { walk, group, zone } = this.step, t = this.target;
    if (t) return this.step.any ? [this.near(t[0])] : t;
    if (walk) return this.run.length ? [white(this.run[this.run.length - 1][0], Math.sign(walk))] : [];
    if (group && this.run.length) return family(this.run[0][0]).filter((m) => !this.run.some((x) => x[0] === m));
    if (group) { const all = [1, 2, 3, 4, 5, 6, 7].flatMap((o) => (group === 2 ? [[o * 12 + 13, o * 12 + 15]] : [[o * 12 + 18, o * 12 + 20, o * 12 + 22]])).filter((l) => l[0] >= this.lo && l[l.length - 1] <= this.hi && !l.some((m) => this.avoid.has(m))); return all.sort((a, b) => Math.abs(a[0] - 64) - Math.abs(b[0] - 64))[0] || []; }
    return [zone === 'low' ? this.lo : this.hi].map((m) => (isWhite(m) ? m : m + (zone === 'low' ? 1 : -1)));
  }
  // la bonne touche la plus proche du milieu, parmi celles qu'on n'a pas déjà jouées
  near(m) { return OCTAVES(m).filter((x) => !this.avoid.has(x) && x >= this.lo && x <= this.hi).sort((a, b) => Math.abs(a - 64) - Math.abs(b - 64))[0] ?? m; }

  // Une touche est jouée. Rend { ok, next (la suite arrive), done (l'étape est finie), say (ce qu'on en dit) }
  // sure : on est certain de la touche (câble, écran). Au micro, on ne parle pas d'octave.
  note(m, { now = 0, sure = true } = {}) {
    if (this.over) return { ok: false };
    const { walk, group, zone, any } = this.step, t = this.target;
    if (this.avoid.has(m)) return { ok: false, say: ELSE };
    if (walk) return this.walk(m, Math.sign(walk), Math.abs(walk));
    if (group) return this.group(m, group);
    if (zone) return this.zone(m, zone);
    if (t.length > 1) return this.chord(m, t, now);
    if (any ? m % 12 === t[0] % 12 : m === t[0]) return this.good(m);
    if (m % 12 === t[0] % 12) return sure ? this.bad(t[0] === 60 && m !== 60 ? 'C’est bien un Do, mais pas celui du milieu.' : t[0] > m ? 'C’est la bonne note, mais plus à droite.' : 'C’est la bonne note, mais plus à gauche.') : { ok: false };
    const way = any ? ((t[0] - m + 126) % 12) - 6 : t[0] - m, dir = way > 0 ? UP : DOWN;
    return this.bad(isWhite(m) ? `C’est un ${named(m)}. ${dir}` : isWhite(t[0]) ? `C’est une touche noire. ${dir}` : dir);
  }
  good(m) {
    this.marks.push([(this.step.k === 'lis' ? 'p' : 't') + (this.step.k === 'lis' ? m : 60 + (m % 12)), !this.err && !this.helped]);
    this.used.push(m); this.i++; this.err = 0; this.helped = this.told = false; this.run = [];
    this.over = this.i >= this.list.length;
    return { ok: true, next: !this.over, done: this.over };
  }
  bad(say) {
    this.err++;
    if (this.err >= 2) this.helped = true;
    if (this.helped && !this.told) { this.told = true; return { ok: false, bad: true, say: `${say} ${this.lit().length === 1 ? LIGHT : ''}`.trim() }; }
    return { ok: false, bad: true, say };
  }
  // on réécoute l'air à rejouer : on le reprend du début
  restart() { this.i = 0; this.err = 0; this.helped = this.told = false; this.run = []; }
  finish(m) { this.used = m; this.over = true; return { ok: true, done: true }; }
  // la personne cherche depuis un moment : on lui montre
  hint() { if (this.over || this.helped) return null; this.helped = this.told = true; return this.lit().length === 1 ? LIGHT : null; }

  walk(m, dir, n) {
    const last = this.run.length ? this.run[this.run.length - 1][0] : null;
    if (last === m) return { ok: false };
    if (last !== null && m === white(last, dir) && isWhite(m)) { this.run.push([m]); this.err = 0; return this.run.length === n ? this.finish(this.run.map((x) => x[0])) : { ok: true }; }
    const back = last !== null && m === white(last, -dir);
    this.run = isWhite(m) ? [[m]] : [];
    if (last === null) return isWhite(m) ? { ok: true } : this.bad('C’est une touche noire.');
    return this.bad(back ? (dir > 0 ? UP : DOWN) : 'Une touche par doigt : elles se suivent.');
  }
  group(m, n) {
    if (isWhite(m)) return this.bad('Cherche une touche noire.');
    if (pack(m) !== n) return this.bad(n === 2 ? 'Celles-là vont par trois.' : 'Celles-là vont par deux.');
    const all = family(m);
    this.run = this.run.filter((x) => all.includes(x[0]) && x[0] !== m); this.run.push([m]); this.err = 0;
    return this.run.length === n ? this.finish(all) : { ok: true };
  }
  zone(m, z) {
    const low = z === 'low', edge = low ? Math.max(48, this.screen ? this.lo + 6 : 0) : Math.min(79, this.screen ? this.hi - 6 : 127);
    // un petit clavier s'arrête plus tôt : la même touche deux fois, c'est qu'il n'y a plus rien après
    if ((low ? m < edge : m > edge) || this.last === m) return this.finish([m]);
    this.last = m;
    return this.bad(low ? 'Encore plus à gauche.' : 'Encore plus à droite.');
  }
  chord(m, t, now) {
    if (!t.includes(m)) return this.bad(`${isWhite(m) ? `C’est un ${named(m)}.` : 'C’est une touche noire.'}`);
    const late = this.run.some((x) => now - x[1] > 2.5);
    this.run = this.run.filter((x) => x[0] !== m && now - x[1] <= 2.5); this.run.push([m, now]);
    if (this.run.length === t.length) { this.used.push(...t); this.i++; this.err = 0; this.helped = this.told = false; this.run = []; this.over = this.i >= this.list.length; return { ok: true, next: !this.over, done: this.over }; }
    return { ok: true, say: late ? 'Joue les notes ensemble.' : null };
  }
}

// --- Où en est la personne : les leçons finies, la leçon en cours, et chaque note avec ses réussites
export const start = () => ({ done: {}, at: null, notes: {} });
const DAY = 864e5;
export function learnt(st, marks, now = Date.now()) {
  for (const [k, ok] of marks) { const n = st.notes[k] || (st.notes[k] = { ok: 0, ko: 0, t: 0 }); n[ok ? 'ok' : 'ko']++; n.t = now; }
  return st;
}
export const lesson = (id) => LESSONS.find((l) => l.id === id) || null;
export const nextLesson = (st) => (st.at && !st.done[st.at.id] && lesson(st.at.id)) || LESSONS.find((l) => !st.done[l.id]) || null;
export const begun = (st) => !!(st.at || Object.keys(st.done).length);
export function progress(st) {
  const done = LESSONS.filter((l) => st.done[l.id]);
  return { done: done.length, total: LESSONS.length, min: LESSONS.filter((l) => !st.done[l.id]).reduce((a, l) => a + l.min, 0) };
}
const SPELL = ['c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'g#', 'a', 'bb', 'b'];
export const spell = (m) => SPELL[m % 12] + (Math.floor(m / 12) - 1);
// Avant une nouvelle leçon, les quatre notes les moins sûres parmi celles qu'on a apprises
export function review(st, now = Date.now()) {
  const ends = Object.values(st.done), last = Math.max(0, ...ends);
  if (!ends.length || now - last < DAY / 6) return null;
  const known = (k) => [...new Set(LESSONS.filter((l) => st.done[l.id] && l[k]).flatMap((l) => pitches(l[k]).flat()))];
  const need = (key) => { const n = st.notes[key]; return n ? (n.ko * 1.5 + 1) / (n.ok + n.ko + 1) + Math.min(1, (now - n.t) / DAY / 7) * 0.5 : 1; };
  const read = known('read'), keys = [...new Set(known('learn').map((m) => 60 + (m % 12)))];
  // une fois qu'on lit, on révise la lecture ; les deux portées ne se mélangent pas
  const low = read.filter((m) => m < 60), high = read.filter((m) => m >= 60), mean = (l) => l.reduce((a, m) => a + need('p' + m), 0) / l.length;
  const set = read.length ? (low.length && (!high.length || mean(low) > mean(high)) ? low : high) : keys;
  const pick = [...set].sort((a, b) => need((read.length ? 'p' : 't') + b) - need((read.length ? 'p' : 't') + a)).slice(0, 4);
  if (pick.length < 3) return null;
  const t = 'Avant de commencer, quelques notes que tu connais.';
  return read.length ? { k: 'lis', t, set: pick.map(spell).join(' '), n: 5, clef: pick[0] < 60 ? 'f' : 'g', review: 1 } : { k: 'trouve', t, want: draw(pick, 5).map(spell).join(' '), any: 1, ask: 1, review: 1 };
}
// deux appareils, ou une sauvegarde : rien ne se perd
export function mergeCourse(a, b) {
  const x = { ...start(), ...a }, y = { ...start(), ...b }, out = { done: { ...y.done }, notes: { ...y.notes }, at: (y.at?.t || 0) > (x.at?.t || 0) ? y.at : x.at };
  for (const [k, v] of Object.entries(x.done)) out.done[k] = Math.min(v, out.done[k] ?? v);
  for (const [k, v] of Object.entries(x.notes)) if (!out.notes[k] || v.ok + v.ko >= out.notes[k].ok + out.notes[k].ko) out.notes[k] = v;
  return out;
}
