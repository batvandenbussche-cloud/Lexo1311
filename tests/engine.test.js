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

// joue une étape entière ; renvoie ce qui a été joué
const playStep = (r, src = 'midi') => { const s = r.e.steps[r.e.stepIdx]; for (const m of new Set(s.notes.map((n) => n.midi))) r.e.noteOn(m, src, 0, 70); return s; };
test('sans aide : rien ne s’allume, sauf la première note ; après un blocage, la note revient, elle seule, et on continue', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'both', input: 'midi', veil: 4, range: [0, 16] }), { e } = r;
  assert.ok(e.lit, 'la toute première note montre où poser les mains'); assert.ok(e.steps[0].notes.every((n) => e.sees(n))); assert.ok(!e.sees(e.steps[1].notes[0]));
  const s0 = playStep(r); assert.ok(e.sees(s0.notes[0]), 'ce qui est joué réapparaît'); assert.ok(!e.lit);
  r.run(0.5); playStep(r); r.run(1); assert.ok(!e.lit); r.run(8); assert.ok(e.lit, 'bloqué : la note se montre'); assert.ok(e.sees(e.steps[2].notes[0])); assert.ok(!e.sees(e.steps[3].notes[0]));
  const at = e.stepIdx; playStep(r); assert.equal(e.stepIdx, at + 1, 'on continue de là'); assert.ok(!e.lit);
  // deux fausses touches : l'aide revient aussi
  e.noteOn(30, 'midi'); assert.ok(!e.lit); e.noteOn(31, 'midi'); assert.ok(e.lit); playStep(r);
  while (!r.res) { if (e.steps[e.stepIdx]) playStep(r); r.run(0.4); }
  assert.equal(r.res.aided, 2); assert.equal(r.res.log.filter((x) => x.aid).length, 2); assert.equal(r.res.score, Math.round(100 * (r.res.total - 2) / r.res.total));
});
test('une note longue se tient : ce n’est pas un blocage', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'midi', veil: 2, range: [0, 64] }), { e } = r;
  const i = e.steps.findIndex((s, k) => k > 1 && s.t - e.steps[k - 1].t > 0.9); while (e.stepIdx < i) { playStep(r); r.run(0.3); }
  r.run((e.steps[i].t - e.steps[i - 1].t) / 0.6 + 2); assert.ok(!e.lit);
});
test('il ne reste que le début des mesures, puis plus rien', () => {
  const r = rig('elise', { mode: 'learn', veil: 3 }), { e } = r, m = e.steps[6].m + 1, first = e.mine.find((n) => n.m === m && n.hand === 'R'), later = e.mine.filter((n) => n.m === m && n.hand === 'R').pop();
  assert.ok(e.sees(first)); assert.ok(!e.sees(later)); e.set({ veil: 4 }); assert.ok(!e.sees(first)); e.set({ veil: 2 }); assert.ok(e.sees(later)); assert.ok(e.sees(first));
});
test('seulement certaines notes : les autres ne sont ni attendues ni comptées', () => {
  const r = rig('elise', { mode: 'learn', input: 'midi' }), { e } = r, only = new Set(e.mine.filter((n) => n.hand === 'R').slice(0, 9).map((n) => n.id));
  e.set({ only }); e.play(); assert.equal(e.mine.length, 9); while (!r.res) { if (e.steps[e.stepIdx]) playStep(r); r.run(0.2); }
  assert.equal(r.res.total, 9); assert.equal(r.res.score, 100); e.set({ only: null }); assert.ok(e.mine.length > 100);
});
test('taper un rythme : n’importe quelle touche au câble, une seule au micro, et chaque frappe est datée', () => {
  for (const [src, key] of [['midi', 40], ['touch', 71], ['mic', 64]]) {
    const r = rig('elise', { mode: 'learn', hands: 'R', input: src, tap: 64, flow: true, rate: 0.5, range: [0, 12] }), { e } = r, times = [];
    assert.deepEqual(e.expected(), [64]);
    if (src === 'mic') assert.equal(e.noteOn(40, 'mic'), 'free');
    while (!r.res) { if (e.steps[e.stepIdx]) { times.push(r.now); assert.equal(e.noteOn(key, src), 'hit'); if (src !== 'mic') assert.equal(e.noteOn(key + 4, src), 'free', 'deux touches ensemble : une frappe'); } r.run(0.3); }
    assert.equal(r.res.score, 100); assert.equal(r.res.log.length, times.length); r.res.log.forEach((x, i) => assert.ok(Math.abs(x.at - times[i]) < 1e-6));
  }
});
test('force, lâcher et pédale sont gardés au câble', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'midi', range: [0, 8] }), { e } = r;
  while (!r.res) { const s = e.steps[e.stepIdx]; if (s) { const m = s.notes[0].midi; e.pedal(true); e.pedal(true); e.noteOn(m, 'midi', 0, 60 + e.stepIdx); r.run(0.2); e.noteOff(m); e.pedal(false); } r.run(0.2); }
  assert.equal(r.res.takes.length, r.res.total); assert.equal(r.res.takes[3].vel, 63); assert.ok(r.res.takes.slice(0, -1).every((t) => Math.abs(t.off - t.at - 0.2) < 0.03)); assert.ok(r.res.pedals.length >= r.res.total * 2 - 2);
});
test('une note jouée un peu en avance garde sa vraie heure', () => {
  const r = rig('elise', { mode: 'learn', input: 'midi' }), { e } = r;
  const i = e.steps.findIndex((s, k) => k && e.steps[k + 1] && new Set(s.notes.map((n) => n.hand)).size === 2 && e.steps[k + 1].notes.length === 1 && !s.notes.some((q) => q.midi === e.steps[k + 1].notes[0].midi));
  while (e.stepIdx < i) { playStep(r); r.run(0.3); }
  const s = e.steps[i], nx = e.steps[i + 1], h = nx.notes[0].hand, t0 = r.now;
  s.notes.filter((n) => n.hand === h).forEach((n) => e.noteOn(n.midi, 'midi')); r.run(0.2); const t1 = r.now; e.noteOn(nx.notes[0].midi, 'midi'); r.run(0.3); s.notes.filter((n) => n.hand !== h).forEach((n) => e.noteOn(n.midi, 'midi'));
  const log = e.judged.log; assert.ok(Math.abs(log[i].at - t0) < 1e-6); assert.ok(Math.abs(log[i + 1].at - t1) < 1e-6);
});

test('sans aide, la note revient aussi après une pause au milieu du passage', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'mic', veil: 4, range: [0, 16] }), { e } = r;
  for (let i = 0; i < 4; i++) { r.run(0.5); chord(e, e.steps[e.stepIdx], 'mic'); }
  r.run(1); assert.ok(!e.lit, 'plus rien n’est allumé'); e.pause(); r.now += 30; e.play();
  r.run(1); assert.ok(!e.lit, 'on lui laisse le temps de chercher'); r.run(14); assert.ok(e.lit, 'la note se montre'); assert.equal(e.judged.aided, 1); assert.equal(e.stepIdx, 4);
});
test('la pédale déjà enfoncée avant la première note est connue', () => {
  const r = rig('ex-ode', { mode: 'learn', hands: 'R', input: 'midi', range: [0, 16] }), { e } = r;
  assert.deepEqual(e.pedals, []); e.pause(); e.pedal(true); assert.deepEqual(e.pedals, []); e.play(); assert.deepEqual(e.pedals.map((p) => p.on), [true]);
  // un nouveau départ s'en souvient, et le même état ne se note pas deux fois
  e.seek(e.startT); e.pedal(true); assert.deepEqual(e.pedals.map((p) => p.on), [true]); r.run(1); e.pedal(false); e.pedal(false); e.pedal(true); assert.deepEqual(e.pedals.map((p) => p.on), [true, false, true]);
  e.pedal(false); e.pause(); e.seek(e.startT); e.play(); assert.deepEqual(e.pedals, []);
});
test('le piano accompagne la personne : jamais avant elle, et la fin se joue en entier', async () => {
  const { duo, handsOf, toRaw } = await import('../js/course.js'), { LESSONS } = await import('../js/lessons.js');
  const airs = LESSONS.flatMap((l) => l.steps).filter((s) => s.k === 'joue' && s.duo);
  assert.ok(airs.length >= 5);
  for (const s of airs) {
    const r = { now: 0, res: null, out: [] }, e = new Engine({ get time() { return r.now; }, stopAll() {}, click() {}, note(m, v, t) { r.out.push([m, t]); } }, { end: (x) => { r.res = x; } });
    const song = buildSong(toRaw(s), { hands: ['R', 'L'] }), run = (sec) => { for (let k = 0; k < sec * 100 && !r.res; k++) { r.now += 0.01; e.frame(); } };
    song.duo = duo(s).map((n) => ({ ...n, t: song.toSec(n.beat), ring: song.toSec(n.beat + n.dur) }));
    e.load(song); e.set({ mode: 'learn', hands: handsOf(s), flow: true, once: true, input: 'midi', duo: true }); e.play();
    // quand la mélodie part après un silence, le piano marque le premier temps ; sinon il attend
    run(3); assert.equal(r.out.length, song.duo.filter((n) => n.t < e.steps[0].t - 0.02).length, `${s.title} : rien d’autre avant la première note`);
    for (const st of [...e.steps]) {
      run(0.2 + (st.t - (e.steps[e.steps.indexOf(st) - 1]?.t ?? st.t)));
      // tout ce qui a déjà sonné tombe avant la note que la personne n'a pas encore jouée
      assert.ok(r.out.length <= song.duo.filter((n) => n.t < st.t - 0.02).length, `${s.title} : l’accompagnement attend`);
      st.notes.forEach((n) => e.noteOn(n.midi, 'midi')); run(0.03);
    }
    run(12); assert.ok(r.res, s.title); assert.equal(r.res.score, 100, s.title);
    assert.equal(r.out.length, song.duo.length, `${s.title} : tout l’accompagnement a sonné`);
  }
});
test('un long silence au début ne se traverse pas : on part juste avant la première note', () => {
  for (const [song, far] of [[buildSong(piece('ex-ode')), false], [buildSong(piece('ex-ode')), true]]) {
    if (far) for (const n of song.notes) { n.t += 15; n.end += 15; }
    const r = { now: 0 }, e = new Engine({ get time() { return r.now; }, stopAll() {}, click() {}, note() {} }, {}); e.load(song);
    for (const mode of ['listen', 'learn', 'play']) { e.set({ mode, hands: 'both', input: 'midi' }); e.seek(0); assert.ok(song.notes[0].t - e.pos <= 1.001, `${mode} : ${song.notes[0].t - e.pos}`); assert.equal(e.pos === 0, !far); }
  }
});
