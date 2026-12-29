import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../js/engine.js';
import { buildSong } from '../js/song.js';
import { piece } from './piece.js';

const rig = (id, opt) => {
  const r = { now: 0, res: null, held: 0 }, e = r.e = new Engine({ get time() { return r.now; }, stopAll() {}, click() {}, note() {} }, { end: (x) => { r.res = x; }, hold: () => { r.held++; } });
  e.load(buildSong(piece(id))); e.set({ once: true, hands: 'both', ...opt }); e.play();
  r.run = (s) => { for (let k = 0; k < s * 100 && !r.res; k++) { r.now += 0.01; e.frame(); } };
  return r;
};
const chord = (e, s, src) => s.notes.forEach((n) => e.noteOn(n.midi, src));

test('une note jouée pendant le décompte lance le morceau, et compte', () => {
  const { e, run } = rig('ex-ode', { mode: 'play', hands: 'R', input: 'mic', range: [0, 8] });
  run(0.4); assert.ok(e.counting); assert.ok(e.expected().includes(e.mine[0].midi));
  assert.equal(e.noteOn(e.mine[0].midi, 'mic'), 'hit'); assert.ok(!e.counting); assert.equal(e.state.get(e.mine[0].id), 'hit');
});
test('en rythme, jouer en avance compte : le morceau rejoint la personne', () => {
  for (const src of ['mic', 'midi', 'touch']) {
    const r = rig('ex-ode', { mode: 'play', hands: 'R', input: src, range: [0, 16], rate: 0.6 }), { e } = r;
    r.run(0.3);
    // une note toutes les 0,55 s alors que le morceau en demande une par seconde environ
    for (const n of [...e.mine]) { assert.ok(src !== 'mic' || e.expected().includes(n.midi), 'le micro écoute déjà cette note'); assert.equal(e.noteOn(n.midi, src), 'hit'); r.run(0.55); }
    r.run(5); assert.equal(r.res.score, 100, src); assert.equal(r.res.miss, 0); assert.equal(r.res.wrong, 0);
  }
});
test('perdu, le morceau attend au lieu de continuer sans la personne', () => {
  const r = rig('ex-ode', { mode: 'play', hands: 'R', input: 'mic', range: [0, 32] }), { e } = r;
  r.run(30); assert.equal(r.held, 1); assert.equal(r.res, null); const at = e.pos; r.run(5); assert.equal(e.pos, at);
  assert.equal(e.noteOn(e.expected()[0], 'mic'), 'hit'); r.run(0.3); assert.ok(e.pos > at);
});
test('note à note : la suivante, jouée trop tôt, n’est pas à refaire', () => {
  const r = rig('elise', { mode: 'learn', input: 'midi' }), { e } = r;
  // deux mains, et la main de l'étape suivante arrive avant que l'autre ait fini
  const i = e.steps.findIndex((s, k) => k && e.steps[k + 1] && new Set(s.notes.map((n) => n.hand)).size === 2 && !e.steps[k + 1].notes.some((n) => s.notes.some((q) => q.midi === n.midi)));
  while (e.stepIdx < i) chord(e, e.steps[e.stepIdx], 'midi');
  const s = e.steps[i], nx = e.steps[i + 1], h = nx.notes[0].hand;
  s.notes.filter((n) => n.hand === h).forEach((n) => e.noteOn(n.midi, 'midi'));
  nx.notes.filter((n) => n.hand === h).forEach((n) => assert.equal(e.noteOn(n.midi, 'midi'), 'hit'));
  s.notes.filter((n) => n.hand !== h).forEach((n) => e.noteOn(n.midi, 'midi'));
  assert.ok(e.stepIdx > i); assert.equal(e.judged.wrong, 0); assert.ok(e.stepIdx > i + 1 || nx.notes.every((n) => n.hand === h || e.need.has(n.midi)));
});
test('au micro, une note entendue ne fait jamais avancer de deux ; deux de suite rejoignent la personne', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'mic' }), { e } = r, m = (k) => e.steps[k].notes[0].midi;
  const i = e.steps.findIndex((s, k) => k >= 2 && e.steps[k + 2] && new Set([m(k), m(k + 1), m(k + 2)]).size === 3);
  while (e.stepIdx < i) { const at = e.stepIdx; chord(e, e.steps[at], 'mic'); assert.equal(e.stepIdx, at + 1); r.run(0.6); }
  assert.ok(e.expected().includes(m(i + 1))); chord(e, e.steps[i + 1], 'mic'); assert.equal(e.stepIdx, i);
  r.run(0.4); assert.ok(e.expected().includes(m(i + 2))); chord(e, e.steps[i + 2], 'mic');
  assert.equal(e.stepIdx, i + 3); assert.equal(e.judged.wrong, 0);
});
test('un écho à l’octave n’avance pas à la place de la personne', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'mic' }), { e } = r, m = e.steps[0].notes[0].midi;
  e.steps[1] = { ...e.steps[1], notes: [{ ...e.steps[1].notes[0], midi: m + 12 }] };
  assert.ok(!e.expected().includes(m + 12));
});
test('plus fluide : le morceau avance à la vitesse choisie, mais s’arrête sur chaque note tant qu’elle n’est pas jouée', () => {
  for (const [id, hands] of [['elise', 'both'], ['carol', 'L'], ['ex-ode', 'R'], ['nocturne-2', 'both']]) for (const src of ['midi', 'mic', 'touch']) {
    const r = rig(id, { mode: 'learn', flow: true, hands, input: src, rate: 0.4, range: [0, 32] }), { e } = r; let sum = 0;
    r.run(60); assert.equal(e.stepIdx, 0, 'rien n’est joué : rien ne passe'); assert.ok(e.pos <= e.steps[0].t + 1e-9);
    for (let i = 0; i < e.steps.length && i < 12; i++) {
      const s = e.steps[i], from = r.now; while (e.pos < s.t - 1e-6) r.run(0.01);
      if (i && i % 5 !== 0) { const due = (s.t - e.steps[i - 1].t) / 0.4; assert.ok(Math.abs(r.now - from - due) < 0.12 + due * 0.1, `${id} ${i} : ${r.now - from} au lieu de ${due}`); }
      r.run(i % 5 === 4 ? 20 : 0.05); // de temps en temps, vingt secondes d'arrêt
      assert.equal(e.stepIdx, i); assert.ok(e.pos <= s.t + 1e-9, 'jamais plus loin que la note attendue'); assert.ok(s.notes.every((n) => !e.state.has(n.id)));
      for (const m of new Set(s.notes.map((n) => n.midi))) e.noteOn(m, src); sum++;
    }
    assert.ok(sum >= 3); assert.equal(e.judged.miss, 0);
  }
});
