import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { advise, forces, melody } from '../js/beauty.js';
import { CATALOG } from '../js/catalog.js';
import { piece } from './piece.js';

const song = buildSong(piece('nocturne-2')), some = (s, a, b) => s.notes.filter((n) => n.m >= a && n.m <= b);
// joue ces notes : vel(n) donne la force, hold la part de la durée tenue
const play = (notes, vel, { hold = 1, k = 2, pedals = [] } = {}) => ({ takes: notes.map((n, i) => ({ n, midi: n.midi, at: n.t * k, vel: vel(n, i), off: n.t * k + (n.end - n.t) * k * hold })), pedals });
const wave = (n, i) => Math.round(6 * Math.sin(i * 0.7) + (n.midi % 5));
const top = melody(song), good = (n, i) => (top.has(n.id) ? 78 : 52) + wave(n, i);

test('bien joué : rien à redire', () => { assert.equal(advise(song, play(some(song, 1, 4), good, { pedals: [] })), null); });
test('la main gauche couvre la mélodie', () => {
  const l = some(song, 1, 4), r = advise(song, play(l, (n, i) => (n.hand === 'R' ? 60 : 80) + wave(n, i))); assert.equal(r.kind, 'balance'); assert.match(r.text, /couvre/);
  assert.match(advise(song, play(l, (n, i) => 70 + wave(n, i))).text, /autant que la mélodie/);
  const ok = advise(song, play(l, good), 'balance'); assert.equal(ok.kind, 'good'); assert.match(ok.text, /Cette fois/);
});
test('un clavier qui ne mesure pas la force ne reçoit pas de reproche sur la force', () => { const r = advise(song, play(some(song, 1, 4), () => 64)); assert.ok(!r || ['cut', 'pedal'].includes(r.kind)); });
test('toutes les notes à la même force, une note qui crie, des touches lâchées trop tôt', () => {
  const s = buildSong(piece('menuet-sol')), l = s.notes.filter((n) => n.hand === 'R' && n.m < 8), t = melody(s);
  assert.equal(advise(s, play(l, (n, i) => 70 + (i % 4))).kind, 'flat');
  const loud = l[9], r = advise(s, play(l, (n, i) => (n === loud ? 118 : 66 + wave(n, i)))); assert.equal(r.kind, 'shout'); assert.equal(r.m, loud.m); assert.match(r.text, /sort plus fort/);
  assert.equal(advise(s, play(l, (n, i) => 70 + 2 * wave(n, i), { hold: 0.3 })).kind, 'cut'); assert.ok(t.size > 50);
  // avec la pédale, lâcher la touche ne coupe rien
  assert.notEqual(advise(s, play(l, (n, i) => 70 + 2 * wave(n, i), { hold: 0.3, pedals: [{ on: true, at: 0 }] }))?.kind, 'cut');
});
test('la pédale gardée pendant que la basse change', () => {
  const l = some(song, 1, 4), a = l[0].t * 2; assert.equal(advise(song, play(l, good, { pedals: [{ on: true, at: a }] })).kind, 'pedal');
  const clean = []; for (const m of new Set(l.map((n) => n.m))) { const t = song.measures[m].t * 2; clean.push({ on: false, at: t + 0.02 }, { on: true, at: t + 0.2 }); } assert.equal(advise(song, play(l, good, { pedals: clean })), null);
});
test('la nuance demandée par la partition, quand elle existe', () => {
  const s = buildSong(piece('sonate-facile')); assert.equal(s.nuanced, true); const t = melody(s), l = s.notes.filter((n) => n.m >= 16 && n.m <= 23);
  const flat = advise(s, play(l, (n, i) => (t.has(n.id) ? 78 : 52) + wave(n, i))), real = advise(s, play(l, (n, i) => (t.has(n.id) ? 0 : -26) + n.vel * 0.8 + wave(n, i)));
  assert.equal(flat?.kind, 'nuance'); assert.match(flat.text, /à partir de la mesure \d+/); assert.notEqual(real?.kind, 'nuance');
  assert.equal(buildSong(piece('clair-de-lune-b')).nuanced, false);
});
test('trop peu de notes : aucun conseil ; le dessin reste dans ses bornes', () => {
  assert.equal(advise(song, play(some(song, 1, 1).slice(0, 8), good)), null); assert.equal(advise(song, null), null); assert.equal(advise(song, { takes: [], pedals: [] }), null);
  for (const f of forces(song, play(some(song, 1, 4), good))) assert.ok(f.x >= 0 && f.x <= 1 && f.v > 0 && f.v <= 1);
});
test('à l’écoute, la mélodie passe toujours au-dessus de l’accompagnement', () => {
  for (const { id } of CATALOG) { const s = buildSong(piece(id)); assert.ok(s.notes.every((n) => n.vel >= 20 && n.vel <= 127), id); if (s.nuanced) continue; const t = melody(s), v = (l) => l.reduce((a, n) => a + n.vel, 0) / l.length, L = s.notes.filter((n) => n.hand === 'L'); if (L.length) assert.ok(v(s.notes.filter((n) => t.has(n.id))) > v(L) + 8, id); }
});
