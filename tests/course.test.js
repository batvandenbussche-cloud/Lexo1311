import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, LESSONS, TEXTS } from '../js/lessons.js';
import { tune, toRaw, duo, pitch, pitches, handsOf, Quiz, draw, start, learnt, nextLesson, progress, review, mergeCourse, spell, named, white, isWhite } from '../js/course.js';
import { buildSong } from '../js/song.js';
import { addFingers } from '../js/fingers.js';
import { CATALOG } from '../js/catalog.js';

const steps = LESSONS.flatMap((l) => l.steps.map((s) => ({ ...s, lesson: l.id }))), plays = steps.filter((s) => s.k === 'joue');

test('le contenu est complet', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  for (const c of CHAPTERS) assert.ok(c.title && c.scene && c.lessons.length);
  for (const l of LESSONS) { assert.ok(l.title && l.sub && l.min >= 3 && l.min <= 8 && l.steps.length, l.id); for (const s of l.steps) assert.ok(['voir', 'trouve', 'lis', 'joue', 'morceau', 'choix'].includes(s.k) && s.t, `${l.id} ${s.k}`); }
  for (const t of TEXTS) assert.ok(t.length < 125, `phrase trop longue à dire : ${t}`);
});

test('chaque air tombe juste dans ses mesures, avec des doigts possibles', () => {
  for (const s of plays) {
    for (const [t, hand] of [[s.r, 'R'], [s.l, 'L'], [s.style ? null : s.duo, 'D']]) {
      if (!t) continue;
      const x = tune(t, { pos: hand === 'L' ? s.posL : s.pos, hand, triad: s.triad });
      x.bars.forEach((b, i) => assert.equal(b, s.num || 4, `${s.lesson}, ${s.title}, mesure ${i + 1} : ${b} temps`));
      if (hand === 'D') continue;
      for (const b of new Set(x.notes.map((n) => n.beat))) {
        const c = x.notes.filter((n) => n.beat === b).sort((p, q) => p.midi - q.midi), f = c.map((n) => n.f).filter(Boolean);
        assert.ok(c[c.length - 1].midi - c[0].midi <= 12, `${s.title} : trop large`);
        for (let i = 1; i < f.length; i++) assert.ok(hand === 'L' ? f[i] < f[i - 1] : f[i] > f[i - 1], `${s.title} : doigts croisés dans un accord`);
      }
    }
    if (s.r && s.l) {
      const R = tune(s.r).notes, L = tune(s.l).notes;
      assert.equal(tune(s.r).beats, tune(s.l).beats, s.title);
      for (const a of R) for (const b of L) if (a.beat < b.beat + b.dur && b.beat < a.beat + a.dur) assert.ok(b.midi < a.midi, `${s.title} : les mains se gênent au temps ${a.beat}`);
    }
    if (s.duo) {
      const end = Math.max(...duo(s).map((n) => n.beat)), len = tune(s.r || s.l, { unit: s.half ? 0.5 : 1 }).beats;
      assert.ok(end < len && end > len - (s.num || 4) * 1.01, `${s.title} : l’accompagnement ne fait pas la même longueur`);
      const mine = tune(s.r || s.l).notes.map((n) => n.midi);
      if (s.style) assert.ok(Math.max(...duo(s).map((n) => n.midi)) <= Math.min(...mine) + 5, s.title);
    }
  }
});

test('les airs se construisent comme de vrais morceaux, avec un doigt sur chaque note', () => {
  for (const s of plays) {
    const song = buildSong(toRaw(s), { hands: ['R', 'L'] });
    addFingers(song);
    assert.ok(song.notes.every((n) => n.f >= 1 && n.f <= 5), s.title);
    assert.ok(song.notes.length >= 4, s.title);
    const h = handsOf(s);
    assert.deepEqual([...new Set(song.notes.map((n) => n.hand))].sort().join(''), h === 'both' ? 'LR' : h, s.title);
  }
});

test('Au clair de la lune, l’Ode et La lettre à Élise ont les bonnes notes', () => {
  const first = (id, i = 0) => tune(plays.filter((s) => s.lesson === id)[i].r).notes.map((n) => n.midi);
  assert.deepEqual(first('doremi').slice(0, 11), [60, 60, 60, 62, 64, 62, 60, 64, 62, 62, 60]);
  assert.deepEqual(first('noire', 1).slice(0, 15), [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 64]);
  assert.deepEqual(first('dieses').slice(0, 17), [76, 75, 76, 75, 76, 71, 74, 72, 69, 60, 64, 69, 71, 64, 68, 71, 72]);
  assert.deepEqual(first('fasol').slice(0, 11), [64, 64, 64, 64, 64, 64, 64, 67, 60, 62, 64]);
});

const quiz = (id, i, o) => new Quiz(LESSONS.find((l) => l.id === id).steps[i], o);
test('cinq touches qui se suivent, du pouce au petit doigt', () => {
  const q = quiz('main', 4);
  assert.deepEqual(q.expected(), []);
  assert.equal(q.note(62).ok, true); assert.equal(q.note(64).ok, true);
  assert.equal(q.note(64).ok, false); assert.equal(q.err, 0); // la même touche, deux fois : rien à dire
  assert.match(q.note(69).say, /elles se suivent/);
  for (const m of [71, 72, 74]) assert.ok(q.note(m).ok);
  assert.equal(q.note(76).done, true); assert.deepEqual(q.used, [69, 71, 72, 74, 76]);
  const r = quiz('main', 5); r.note(67); assert.match(r.note(69).say, /gauche/);
  for (const m of [67, 65, 64]) assert.ok(r.note(m).ok);
  assert.equal(r.note(62).done, true);
});
test('les groupes de touches noires', () => {
  const q = quiz('noires', 1);
  assert.match(q.note(60).say, /touche noire/); assert.match(q.note(66).say, /par trois/);
  assert.equal(q.lit().length, 2); // deux erreurs : on montre
  assert.equal(q.note(63).done, undefined); assert.equal(q.note(61).done, true);
  const r = quiz('noires', 2, { avoid: q.used });
  assert.match(r.note(61).say, /Un autre/); r.note(75); assert.equal(r.note(73).done, true);
  const t = quiz('noires', 3); t.note(66); t.note(70); assert.equal(t.note(68).done, true);
});
test('le grave et l’aigu, même sur un petit clavier', () => {
  assert.equal(quiz('noires', 4).note(30).done, true);
  const q = quiz('noires', 4); assert.match(q.note(60).say, /plus à gauche/); assert.equal(q.note(53).ok, false); assert.equal(q.note(53).done, true);
  assert.equal(quiz('noires', 4, { lo: 48, hi: 84, screen: true }).note(50).done, true);
  assert.equal(quiz('noires', 5, { lo: 48, hi: 84, screen: true }).note(83).done, true);
});
test('trouver un Do, puis un autre, puis celui du milieu', () => {
  const q = quiz('do', 1); assert.ok(q.expected().includes(24) && q.expected().includes(108));
  assert.equal(q.note(62).say, 'C’est un Ré. Va plus à gauche.'); assert.equal(q.note(59).say, 'C’est un Si. Va plus à droite. La touche s’allume, joue-la.');
  assert.deepEqual(q.lit(), [60]); assert.equal(q.note(48).done, true); assert.deepEqual(q.marks, [['t60', false]]);
  const r = quiz('do', 2, { avoid: q.used }); assert.match(r.note(48).say, /Un autre/); assert.equal(r.note(72).done, true); assert.deepEqual(r.marks, [['t60', true]]);
  const m = quiz('do', 4); assert.deepEqual(m.expected(), [60]); assert.match(m.note(72).say, /pas celui du milieu/); assert.equal(m.note(72, { sure: false }).say, undefined);
  assert.equal(m.note(60).next, true); assert.equal(m.note(60).done, true);
});
test('demander les notes une par une, et aider quand ça coince', () => {
  const q = quiz('doremi', 1); assert.equal(q.ask, 'Joue un Do.'); q.note(60); assert.equal(q.ask, 'Joue un Ré.');
  assert.deepEqual(q.lit(), []); assert.match(q.hint(), /s’allume/); assert.deepEqual(q.lit(), [62]); assert.equal(q.hint(), null);
  q.note(62); assert.deepEqual(q.lit(), []); assert.equal(q.at, 2);
});
test('un accord : les trois notes ensemble', () => {
  const q = quiz('accord', 1); q.note(60, { now: 1 }); q.note(64, { now: 1.1 }); assert.deepEqual(q.expected(), [67]);
  assert.equal(q.note(67, { now: 1.2 }).next, true);
  q.note(60, { now: 5 }); assert.match(q.note(64, { now: 9 }).say, /ensemble/); q.note(67, { now: 9.1 }); assert.equal(q.note(60, { now: 9.2 }).done, true);
});
test('lire : chaque note passe, jamais deux fois la même à la suite', () => {
  for (let k = 0; k < 40; k++) { const l = draw([1, 2, 3, 4], 9); assert.equal(new Set(l.slice(0, 4)).size, 4); l.forEach((x, i) => assert.notEqual(x, l[i - 1])); }
  const q = quiz('portee', 3); let n = 0; while (!q.over) { q.note(q.target[0]); n++; }
  assert.equal(n, 7); assert.ok(q.marks.every(([k, ok]) => /^p6[024]$/.test(k) && ok));
});
test('la suite des leçons, la révision et la réunion de deux appareils', () => {
  const st = start(); assert.equal(nextLesson(st).id, 'main'); assert.equal(review(st), null);
  const now = 1e12; st.done.main = now; st.done.noires = now; st.done.do = now; st.done.doremi = now;
  assert.equal(nextLesson(st).id, 'fasol'); assert.equal(review(st, now + 36e5), null);
  learnt(st, [['t60', true], ['t62', false], ['t64', true]], now);
  const r = review(st, now + 864e5); assert.equal(r.k, 'trouve'); assert.equal(r.want.split(' ').length, 5); assert.ok(r.want.includes('d4'));
  st.done.portee = now; assert.equal(review(st, now + 864e5).k, 'lis');
  st.at = { id: 'fasol', step: 2, t: now }; assert.equal(nextLesson(st).id, 'fasol');
  const m = mergeCourse(st, { done: { fasol: now + 5 }, notes: { t60: { ok: 9, ko: 0, t: 1 } }, at: null });
  assert.equal(progress(m).done, 6); assert.equal(m.notes.t60.ok, 9); assert.equal(m.notes.t62.ko, 1); assert.equal(nextLesson(m).id, 'lasi');
  assert.deepEqual(mergeCourse(undefined, undefined), start());
  for (let k = 36; k < 90; k++) assert.equal(pitch(spell(k)), k);
  assert.equal(named(66), 'Fa dièse'); assert.equal(white(59, 1), 60); assert.ok(isWhite(65) && !isWhite(66));
});
test('les morceaux proposés à la fin existent', () => {
  const ids = steps.flatMap((s) => (s.k === 'choix' ? s.of : s.k === 'morceau' ? [s.id] : []));
  for (const id of ids) assert.ok(CATALOG.some((c) => c.id === id), id);
  for (const s of steps.filter((x) => x.want)) pitches(s.want);
});

test('la sauvegarde emporte le cours, et la reprendre ne fait rien perdre', async () => {
  const mem = new Map(); globalThis.localStorage ??= { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const store = await import('../js/store.js'), a = { ...start(), done: { main: 5 }, notes: { t60: { ok: 3, ko: 1, t: 9 } } };
  store.prefs.set('course', a); const file = store.backup();
  store.prefs.set('course', { ...start(), done: { noires: 7 } }); await store.restore(file);
  const c = store.prefs.get('course'); assert.deepEqual(c.done, { main: 5, noires: 7 }); assert.equal(c.notes.t60.ok, 3);
  // une sauvegarde d'avant le cours se reprend aussi
  await store.restore(JSON.stringify({ lexo: 1, songs: [], days: {} })); assert.deepEqual(store.prefs.get('course').done, { main: 5, noires: 7 });
});
