import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { EXAMPLES } from '../js/examples.js';
import { Coach, makePassages } from '../js/coach.js';

const ode = () => buildSong(EXAMPLES[0].raw());
test('les passages couvrent tout le morceau et les répétitions sont repérées', () => {
  const s = ode(), ps = makePassages(s);
  assert.equal(ps[0].a, 0); assert.equal(ps.at(-1).b, s.measures.length - 1);
  ps.forEach((p, i) => i && assert.equal(p.a, ps[i - 1].b + 1));
  assert.equal(ps.length, 4); assert.equal(ps[3].same, 1, 'la dernière phrase reprend la deuxième');
});
test('le guide avance étape par étape puis propose le morceau entier', () => {
  const rec = { stats: {} }, c = new Coach(ode(), rec, 'full');
  const seen = [];
  for (let i = 0; i < 60; i++) { const n = c.next(); if (n.whole) break; seen.push(n.p.i + n.step); c.record(n.p, n.step, 90); }
  assert.deepEqual(seen.slice(0, 7), ['0listen', '0R', '0L', '0both', '0tempo', '0tempo', '1listen']);
  assert.ok(seen.includes('1link')); assert.ok(c.next().whole); assert.equal(c.total(), 1);
  const later = c.next(Date.now() + 5 * 864e5);
  assert.ok(later.review);
});
test('un essai raté ne valide pas l’étape', () => {
  const c = new Coach(ode(), { stats: {} }, 'full'), p = c.passages[0];
  assert.equal(c.record(p, 'R', 40), false); assert.equal(c.isDone(p, 'R'), false);
});
