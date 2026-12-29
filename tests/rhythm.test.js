import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { compare, extract, sound } from '../js/rhythm.js';
import { CATALOG } from '../js/catalog.js';
import { piece } from './piece.js';

// une main joue ces durées (en temps), à la suite
const tune = (durs, midis = [67, 69, 71, 72]) => { let b = 0; return buildSong({ tracks: [{ notes: durs.map((d, i) => { const n = { beat: b, dur: d, midi: midis[i % midis.length], vel: 80 }; b += d; return n; }) }], tempos: [{ beat: 0, spq: 0.5 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [], pedals: [] }, { hands: ['R'] }); };
// quelqu'un joue le morceau : how(i, durée écrite en secondes) rend la durée jouée
const play = (song, how, extra = () => ({})) => { let at = 10; const l = song.notes; return l.map((n, i) => { const e = { beat: n.beat, notes: [n], at, wrong: 0, doubt: 0, ...extra(i) }; if (l[i + 1]) at += how(i, l[i + 1].t - n.t); return e; }); };
const rep = (l, n) => Array.from({ length: n }, () => l).flat();

test('jouer juste, même deux fois trop lentement ou en ralentissant doucement, est un rythme juste', () => {
  const s = tune(rep([1.5, 0.5, 1, 1], 6));
  for (const k of [0.8, 1, 2, 3.5]) { const c = compare(s, play(s, (i, w) => w * k)); assert.equal(c.score, 100); assert.equal(c.focus, null); assert.equal(c.drift, null); assert.ok(Math.abs(c.pace - k) < 0.01); }
  const slow = compare(s, play(s, (i, w) => w * (1.5 + i * 0.01))); assert.equal(slow.focus, null); assert.ok(slow.score > 95);
  // de petites irrégularités humaines ne sont pas des erreurs
  const human = compare(s, play(s, (i, w) => w * 1.6 * (1 + 0.12 * Math.sin(i * 2.3)))); assert.equal(human.focus, null);
});
test('un rythme pointé aplati est reconnu, nommé, et montré', () => {
  const s = tune(rep([0.75, 0.25], 10)), c = compare(s, play(s, () => 0.4));
  assert.ok(c.score < 40, String(c.score)); assert.ok(['flat1', 'flat2'].includes(c.focus.type)); assert.ok(c.focus.times >= 8);
  assert.match(c.focus.text, /^Mesure \d+ : le (Sol|La|Si|Do) dure trois fois plus longtemps que le (Sol|La|Si|Do) (qui suit|juste avant)\. Tu les joues presque pareil\.$/);
  const x = extract(c); assert.ok(x.cells.length >= 4 && x.cells.length <= 8); assert.ok(Math.abs(x.cells.reduce((a, q) => a + q.want - q.got, 0)) < 1e-6, 'les deux rangées ont la même longueur');
  const mine = sound(x, true), good = sound(x, false); assert.equal(mine.notes.length, good.notes.length); assert.notDeepEqual(mine.notes.map((n) => n.at), good.notes.map((n) => n.at));
  assert.ok(Math.abs(mine.notes.at(-1).at - good.notes.at(-1).at) < 1e-6); assert.ok(good.notes.at(-1).at <= 9.001);
});
test('des notes égales jouées inégales, une note trop courte, un arrêt', () => {
  const e = tune(rep([0.5], 24)), c = compare(e, play(e, (i) => (i % 2 ? 0.2 : 0.42))); assert.equal(c.focus.type, 'uneven'); assert.match(c.focus.text, /durent autant l’un que l’autre/);
  const s = tune(rep([1, 1, 2], 6)), d = compare(s, play(s, (i, w) => (i === 8 ? w * 0.45 : w))); assert.ok(d.focus); assert.equal(d.focus.m, Math.floor(s.notes[8].beat / 4)); assert.ok(d.score > 85);
  // chercher une note n'est pas une erreur de rythme
  const h = compare(s, play(s, (i, w) => (i === 7 ? w + 4 : w))); assert.equal(h.focus, null); assert.equal(h.gaps.filter((g) => g.kind === 'stop').length, 1);
  const w = compare(s, play(s, (i, q) => (i === 7 ? q * 2 : q), (i) => (i === 8 ? { wrong: 2 } : {}))); assert.equal(w.focus, null, 'une fausse note fausse aussi le temps : on n’en dit rien');
});
test('accélérer au fil du passage se voit', () => {
  const s = tune(rep([1], 30)); assert.equal(compare(s, play(s, (i, w) => w * (2.4 - i * 0.06))).drift, 'fast'); assert.equal(compare(s, play(s, (i, w) => w * (1 + i * 0.05))).drift, 'slow');
});
test('trop peu de notes, ou des instants inconnus : on ne dit rien', () => {
  const s = tune([1, 1, 1, 1, 1]); assert.equal(compare(s, play(s, (i, w) => w)), null); assert.equal(compare(s, []), null); assert.equal(compare(s, null), null); assert.equal(extract(null), null);
  const l = tune(rep([1], 20)); assert.equal(compare(l, play(l, (i, w) => w).map((e) => ({ ...e, at: null }))), null);
});
test('dans tous les morceaux : jouer ce qui est écrit donne un rythme juste, et tout aplatir donne une phrase correcte', () => {
  let said = 0;
  for (const { id } of CATALOG) {
    const s = buildSong(piece(id)), steps = []; for (const n of s.notes) { if (n.hand !== 'R') continue; const o = steps.at(-1); if (o && n.beat - o.beat < 0.04) o.notes.push(n); else steps.push({ beat: n.beat, notes: [n], wrong: 0 }); }
    const part = steps.slice(0, 80), good = part.map((e) => ({ ...e, at: s.toSec(e.beat) * 1.7 })), c = compare(s, good); if (!c) continue;
    assert.ok(c.score >= 97, `${id} ${c.score}`); assert.equal(c.focus, null, id);
    const flat = compare(s, part.map((e, i) => ({ ...e, at: i * 0.4 }))); if (!flat.focus) continue; said++;
    assert.match(flat.focus.text, /^Mesure \d+ : [^.]+\.( [^.]+\.)?$/); assert.doesNotMatch(flat.focus.text, /undefined|NaN|null/); const x = extract(flat); for (const m of [true, false]) assert.ok(sound(x, m).notes.every((n) => n.at >= 0 && n.dur > 0 && n.midi > 20));
  }
  assert.ok(said > 40, String(said));
});

test('l’extrait s’arrête là où une note a été cherchée : la bonne version reste à l’allure de la personne', () => {
  // un rythme pointé joué deux fois plus lentement, aplati une fois, puis douze secondes à chercher une note, deux notes plus loin
  const s = tune(rep([0.75, 0.25], 10)), c = compare(s, play(s, (i, w) => (i === 8 ? 0.5 : i === 9 ? 0.5 : i === 11 ? 12 : w * 2), (i) => (i === 12 ? { wrong: 1 } : {})));
  assert.ok(c.focus); const x = extract(c); assert.ok(x.list.every((g) => g.sure)); assert.ok(Math.abs(x.pace - 2) < 0.3, `allure ${x.pace.toFixed(2)}`); assert.ok(x.cells.every((q) => q.got < 3));
});
test('une durée seule entre deux notes cherchées ne se compare à rien : on n’en parle pas', () => {
  const s = tune(rep([1], 24)), c = compare(s, play(s, (i, w) => (i === 10 ? w * 1.9 : w), (i) => (i === 10 || i === 12 ? { wrong: 1 } : {})));
  assert.equal(c.gaps.find((g) => g.i === 11).kind, 'long'); assert.equal(c.focus, null); assert.equal(extract(c), null);
  // tout extrait montré a de quoi comparer
  for (let k = 0; k < 60; k++) { let x = k * 7919 + 1; const r = () => (x = (x * 48271) % 2147483647) / 2147483647, t = tune(rep([0.75, 0.25, 1, 0.5, 0.5], 8)), d = compare(t, play(t, (i, w) => w * (0.6 + r() * 1.3) * (r() < 0.1 ? 4 : 1), () => (r() < 0.3 ? { wrong: 1 } : {}))), y = extract(d); if (y) { assert.ok(y.list.length > 1); assert.ok(y.cells.some((q) => Math.abs(q.want - q.got) > 0.02)); } }
});
