import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong, nameFr } from '../js/song.js';
import { CATALOG } from '../js/catalog.js';
import { piece } from './piece.js';
import { Coach, Drill, fragments, makePassages, weakSpot } from '../js/coach.js';
import { addFingers } from '../js/fingers.js';

const ode = () => buildSong(piece('ex-ode'));
test('les passages couvrent tout le morceau et les répétitions sont repérées', () => {
  const s = ode(), ps = makePassages(s);
  assert.equal(ps[0].a, 0); assert.equal(ps.at(-1).b, s.measures.length - 1);
  ps.forEach((p, i) => i && assert.equal(p.a, ps[i - 1].b + 1));
  assert.equal(ps.length, 4); assert.equal(ps[3].same, 1, 'la dernière phrase reprend la deuxième');
});
test('le guide avance étape par étape puis propose le morceau entier', () => {
  const rec = { stats: {} }, c = new Coach(ode(), rec, 'full'), seen = [];
  for (let i = 0; i < 90; i++) { const n = c.next(); if (n.whole) break; seen.push(n.p.i + n.step); c.finish(n.p, n.step); }
  assert.deepEqual(seen.slice(0, 7), ['0listen', '0R', '0Rt', '0L', '0both', '0tempo', '1listen']);
  assert.ok(seen.includes('1link')); assert.ok(c.next().whole); assert.equal(c.total(), 1);
  assert.ok(c.next(Date.now() + 5 * 864e5).review);
});
test('les progrès enregistrés avant la nouvelle méthode sont gardés', () => {
  const old = { listen: 1, R: 1, L: 1, both: 1, tempo: 1, link: 1 }, song = ode();
  const c = new Coach(song, { stats: { coach: { full: { 0: { done: { ...old }, t: 2, u: Date.now() }, 1: { done: { listen: 1, R: 1, L: 1, both: 1 }, t: 1, u: Date.now() } } } } }, 'full');
  assert.ok(c.complete(c.passages[0])); assert.equal(c.next().p.i, 1); assert.equal(c.next().step, 'tempo');
  assert.equal(c.rate(c.passages[1], 'tempo'), 0.6);
});
test('les fragments couvrent le passage et vont jusqu’à la note suivante', () => {
  const s = buildSong(piece('sonate-clair-3'));
  for (const p of makePassages(s).slice(0, 40)) for (const h of ['R', 'L', 'both']) {
    const { units, plan } = fragments(s, p, h), z = s.measures[p.b];
    assert.equal(units[0][0], s.measures[p.a].beat); assert.ok(Math.abs(units.at(-1)[1] - z.beat - z.len) < 1e-6);
    units.forEach((u, i) => { assert.ok(u[1] > u[0]); if (i) assert.equal(u[0], units[i - 1][1]); });
    assert.ok(plan.length <= 8, `passage ${p.i} : ${plan.length} fragments`);
  }
});
test('une étape ratée est démontée en fragments, puis recollée', () => {
  const s = buildSong(piece('sonate-clair-3')), d = new Drill(s, makePassages(s)[0], 'R');
  assert.equal(d.push(40).do, 'split');
  const parts = d.parts.length;
  assert.equal(d.push(50).do, 'again'); assert.equal(d.push(50).do, 'again'); assert.equal(d.push(50).do, 'model');
  assert.equal(d.push(90).do, 'more'); assert.equal(d.push(90).do, 'next');
  for (let i = 1; i < parts; i++) assert.ok(['next', 'join'].includes(d.push(100).do));
  assert.equal(d.stage, 'last'); assert.equal(d.push(90).do, 'done');
});
test('le tempo monte quand c’est propre et redescend quand ça coince', () => {
  const s = ode(), d = new Drill(s, makePassages(s)[0], 'tempo');
  assert.equal(d.rate, 0.4); assert.equal(d.push(85).do, 'faster'); assert.equal(d.rate, 0.5);
  d.push(20); assert.equal(d.push(20).do, 'slower'); assert.equal(d.rate, 0.4);
  let n = 0, r; do { r = d.push(100); n++; } while (r.do !== 'done' && n < 20);
  assert.equal(r.do, 'done'); assert.equal(d.rate, 0.8);
});
test('les doigtés suivent les gammes habituelles', () => {
  const line = (ms, hand) => { const notes = ms.map((midi, i) => ({ midi, hand, beat: i * 0.5, t: i * 0.25, end: i * 0.25 + 0.2 })); addFingers({ notes }); return notes.map((n) => n.f).join(''); };
  assert.equal(line([60, 62, 64, 65, 67, 69, 71, 72], 'R'), '12312345');
  assert.equal(line([48, 50, 52, 53, 55, 57, 59, 60], 'L'), '54321321');
  const s = addFingers(ode());
  assert.ok(s.notes.every((n) => n.f >= 1 && n.f <= 5));
});
test('aucun passage ne demande trop de fragments, et le métronome bat à une vitesse utile', () => {
  for (const id of ['clair-de-lune-b', 'nocturne-2', 'sonate-clair-3', 'gymnopedie-1', 'prelude-rach']) {
    const s = buildSong(piece(id));
    for (const p of makePassages(s)) assert.ok(fragments(s, p, 'both').plan.length <= 11, `${id} ${p.i}`);
    const m = s.measures[4], bpm = 60 / (s.toSec(m.beat + s.pulse(m)) - m.t);
    assert.ok(bpm > 38 && bpm < 220, `${id} : ${bpm}`);
  }
});

// journal d'un essai : fautes seulement là où `bad` le dit
const played = (s, d, bad) => {
  const list = s.notes.filter((n) => n.beat >= d.range[0] - 0.02 && n.beat < d.range[1] - 0.02 && (d.hand === 'both' || n.hand === d.hand)), log = [];
  for (const n of list) { const l = log.at(-1); if (l && n.beat - l.beat < 0.04) l.notes.push(n); else log.push({ beat: n.beat, notes: [n], wrong: 0, hands: [] }); }
  for (const o of log) { const x = o.notes.find(bad); if (x) { o.wrong = 1; o.hands = [[x.hand, 1]]; } }
  return { log, score: Math.round(100 * log.filter((o) => !o.wrong).length / log.length) };
};
test('le guide trouve l’endroit difficile et la main fautive', () => {
  const s = buildSong(piece('fantaisie-impromptu')), p = makePassages(s).find((x) => x.R && x.L), d = new Drill(s, p, 'both');
  const m = s.measures[p.b], bad = (n) => n.hand === 'L' && n.m === p.b && n.beat - m.beat < 0.7;
  const { log, score } = played(s, d, bad), w = weakSpot(s, log);
  assert.ok(w); assert.equal(w.m, p.b); assert.equal(w.hand, 'L'); assert.equal(w.why, 'notes'); assert.ok(w.b - w.a < 3, `${w.b - w.a} temps`);
  assert.equal(weakSpot(s, played(s, d, () => false).log), null);
  // seul, puis les deux mains, puis avec ce qui précède, puis tout le passage
  assert.equal(d.push(score, w).do, 'spot'); assert.equal(d.hand, 'L'); assert.equal(d.mode, 'learn');
  assert.equal(d.push(100).do, 'more'); assert.equal(d.push(100).do, 'join'); assert.equal(d.hand, 'both');
  const from = d.range[0]; assert.equal(d.push(90).do, 'before'); assert.ok(d.range[0] < from);
  assert.equal(d.push(90).do, 'back'); assert.equal(d.task, null); assert.equal(d.push(95).do, 'done');
});
test('un endroit qui résiste ne bloque jamais la séance', () => {
  for (const [id, step] of [['sonate-clair-3', 'R'], ['fantaisie-impromptu', 'both'], ['sonate-clair-3', 'tempo'], ['ex-ode', 'both']]) {
    const s = buildSong(piece(id)), p = makePassages(s).find((x) => x.R && x.L), d = new Drill(s, p, step), hard = s.notes.filter((n) => n.m === p.a && d.hands !== (n.hand === 'R' ? 'L' : 'R'))[3];
    let n = 0, r, luck = 0;
    // l'élève rate cet endroit neuf fois sur dix au début, puis de moins en moins
    do { const t = played(s, d, (x) => x === hard && (luck = (luck * 7 + 3) % 10) >= Math.min(8, n / 8)); r = d.push(t.score, weakSpot(s, t.log)); n++; } while (r.do !== 'done' && n < 150);
    assert.equal(r.do, 'done', `${id} ${step} : ${n} essais`);
  }
});
test('une main jouée sans hésiter dispense de l’étape en rythme, les endroits difficiles sont retenus puis oubliés', () => {
  const s = buildSong(piece('sonate-clair-3')), rec = { stats: {} }, c = new Coach(s, rec, 'full'), p = c.passages[0], log = [{ want: 0.1, wait: 0.1 }, { want: 0.1, wait: 0.1 }];
  c.finish(p, 'R'); assert.equal(c.learnFrom(p, 'R', { score: 100, tries: 1, hes: 0, log }).skipped, 'Rt'); assert.ok(c.isDone(p, 'Rt'));
  c.finish(p, 'L'); assert.ok(!c.learnFrom(p, 'L', { score: 90, tries: 3, hes: 2, log }).skipped); assert.ok(!c.isDone(p, 'Lt'));
  const spot = { a: 4, b: 5, v: 2, hand: 'L', m: 1 };
  c.remember(p, spot, [0, 8]); c.remember(p, spot, [0, 8]);
  assert.equal(c.weak().length, 1); assert.equal(c.weak()[0].spot.m, 1); assert.equal(JSON.stringify(rec).includes('"w"'), true);
  for (let i = 0; i < 4; i++) c.remember(p, null, [0, 8]);
  assert.equal(c.weak().length, 0);
});
test('les doigtés imprimés sont repris et restent cohérents', () => {
  const s = buildSong(piece('sonate-clair-3')), n = s.notes.filter((x) => x.f0); assert.ok(n.length > 600);
  addFingers(s); assert.ok(n.filter((x) => x.f === x.f0).length / n.length > 0.97);
});
test('chaque note de chaque morceau a une main, un nom et un doigt, dans les trois versions', () => {
  for (const { id } of CATALOG) for (const level of ['full', 'medium', 'easy']) {
    const s = addFingers(buildSong(piece(id), { level }));
    for (const n of s.notes) assert.ok(n.f >= 1 && n.f <= 5 && (n.hand === 'R' || n.hand === 'L') && nameFr(n), `${id} ${level} mesure ${n.m + 1}`);
  }
});

test('un passage appris revient le lendemain, puis de plus en plus tard', () => {
  const day = 864e5, t0 = new Date(2026, 0, 5, 20).getTime(), rec = { stats: {} }, c = new Coach(ode(), rec, 'full'), p = c.passages[0];
  for (const s of c.steps(p)) c.finish(p, s, t0);
  assert.ok(!c.next(t0).review, 'pas le jour même');
  const gaps = []; let t = t0, last = t0;
  for (let d = 1; d < 130 && gaps.length < 5; d++) { t = t0 + d * day; if (c.reviews(t).includes(p)) { gaps.push(Math.round((t - last) / day)); last = t; c.finish(p, 'tempo', t); } }
  assert.deepEqual(gaps, [1, 3, 7, 14, 30]);
  // refait trop tôt : le calendrier ne bouge pas ; raté le jour venu : on revient le lendemain
  const due = c.due(p); c.finish(p, 'tempo', t + day); assert.equal(c.due(p), due);
  c.finish(p, 'tempo', due + day / 2, false); assert.equal(Math.round((c.due(p) - due) / day), 1);
});
test('trois révisions par jour au plus, puis on avance', () => {
  const day = 864e5, t0 = new Date(2026, 0, 5, 20).getTime(), c = new Coach(buildSong(piece('elise')), { stats: {} }, 'full'), l = c.toLearn();
  for (const p of l.slice(0, 5)) for (const s of c.steps(p)) c.finish(p, s, t0);
  let n = 0; while (c.next(t0 + day).review) { c.finish(c.next(t0 + day).p, 'tempo', t0 + day); n++; }
  assert.equal(n, 3); assert.ok(c.next(t0 + 2 * day).review);
});
test('quatre passages appris se jouent d’un trait avant le morceau entier, dans tous les morceaux', () => {
  for (const { id } of CATALOG) {
    const c = new Coach(buildSong(piece(id)), { stats: {} }, 'full'), S = c.sections(), t = Date.now();
    if (c.passages.length < 6) { assert.equal(S.length, 0); continue; }
    assert.equal(S[0].a, 0); assert.equal(S.at(-1).b, c.passages.length - 1); S.forEach((s, i) => { assert.ok(s.b > s.a); if (i) assert.equal(s.a, S[i - 1].b + 1); });
    let k = 0, seen = 0; for (let n; !(n = c.next(t)).whole; k++) { assert.ok(k < 2000, id); if (n.section) { assert.ok(c.minutes(n.p, n.step) >= 1); seen++; c.finishSection(n.section); } else { assert.ok(!n.review); c.finish(n.p, n.step, t); } }
    assert.equal(seen, S.length, id); assert.equal(c.total(), 1);
  }
});
test('en rythme, taper à côté fait baisser la note', async () => {
  const { Engine } = await import('../js/engine.js'), s = ode(), run = (extra) => {
    let now = 0, res; const e = new Engine({ get time() { return now; }, stopAll() {}, click() {}, note() {} }, { end: (r) => { res = r; } });
    e.load(s); e.set({ mode: 'play', hands: 'R', input: 'midi', once: true, range: [0, 16] }); e.play();
    const todo = [...e.mine];
    while (!res && now < 60) { now += 0.01; e.frame(); while (todo.length && todo[0].t <= e.pos) { const n = todo.shift(); e.noteOn(n.midi, 'midi'); for (let i = 0; i < extra; i++) e.noteOn(n.midi + 1, 'midi'); } }
    return res.score;
  };
  assert.equal(run(0), 100); assert.ok(run(1) < 80, String(run(1)));
});
