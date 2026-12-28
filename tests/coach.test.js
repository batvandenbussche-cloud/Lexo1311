import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { piece } from './piece.js';
import { Coach, Drill, fragments, makePassages } from '../js/coach.js';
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
