// Reconnaître un air à l'écoute, quel que soit le ton, le tempo ou l'instrument.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { CATALOG } from '../js/catalog.js';
import { entry, looks, pack, rank, shape, shapeOf, spectra, spots, Tape, unpack, verdict } from '../js/airs.js';
import { buildSong } from '../js/song.js';
import { piece } from './piece.js';

const f = fs.readFileSync(new URL('../assets/airs.bin', import.meta.url)), index = unpack(f.buffer.slice(f.byteOffset, f.byteOffset + f.length));
const RATE = 22050; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
// un morceau joué par un instrument tenu (rien d'un piano), plus vite, dans un autre ton, un peu faux, avec du bruit
function sound(id, from, secs, { up = 0, speed = 1, cents = 0 } = {}) {
  const x = new Float32Array(secs * RATE).map(() => (rnd() - 0.5) * 0.02);
  for (const n of buildSong(piece(id)).notes) {
    const t = (n.t - from) / speed, d = Math.max(0.12, (n.end - n.t) / speed); if (t < 0 || t > secs) continue;
    const f0 = 440 * 2 ** ((n.midi + up + cents / 100 - 69) / 12);
    for (let i = 0, a = Math.floor(t * RATE); i < d * RATE && a + i < x.length; i++) { const e = Math.min(1, i / 600, (d * RATE - i) / 600) * 0.1, p = 2 * Math.PI * f0 * i / RATE; x[a + i] += e * (Math.sin(p) + 0.6 * Math.sin(2 * p) + 0.5 * Math.sin(3 * p) + 0.3 * Math.sin(4 * p)); }
  }
  return x;
}
const hear = (x, ix = index) => verdict([rank(shape(spectra(x, RATE)), ix)]);

test('l’index contient tous les morceaux, à jour', () => {
  assert.deepEqual(index.map((p) => p.id), CATALOG.map((p) => p.id), 'relancer tools/build-airs.mjs');
  for (const id of ['elise', 'bella-ciao']) { const now = shapeOf(buildSong(piece(id)).notes), kept = index.find((p) => p.id === id).at[1].fine; assert.equal(kept.length, now.length); let dot = 0; for (let i = 0; i < now.length; i++) dot += now[i] * kept[i]; assert.ok(dot / (now.length / 12) > 0.97, `${id} a changé : relancer tools/build-airs.mjs`); }
});
test('un air est reconnu dans un autre ton, un autre tempo et sur un autre instrument', () => {
  for (const [id, from, o] of [['bella-ciao', 5, { up: 3, speed: 1.15 }], ['elise', 0, { up: -2, speed: 0.85, cents: 30 }], ['korobeiniki', 4, { up: 5 }]]) { const v = hear(sound(id, from, 20, o)); assert.equal(v.best, id); assert.ok(v.sure, `${id} : avance de ${v.lead.toFixed(3)}`); }
});
test('un air absent, du bruit ou le silence ne sont jamais donnés pour sûrs', () => {
  const x = sound('bella-ciao', 5, 20); assert.equal(hear(x, index.filter((p) => p.id !== 'bella-ciao')).sure, false);
  assert.equal(hear(new Float32Array(20 * RATE).map(() => rnd() - 0.5)).sure, false);
  assert.equal(shape(spectra(new Float32Array(20 * RATE), RATE)), null);
  const l = [{ id: 'a', score: 0.7 }, { id: 'b', score: 0.638 }]; assert.equal(verdict([l]).sure, true); assert.equal(verdict([l], 15).sure, false); // peu entendu : on attend
  // une chanson pop sur les accords du Canon n'est pas le Canon ; le vrai Canon a une avance bien plus nette
  const c = (score) => [{ id: 'canon', score }, { id: 'b', score: 0.65 }]; assert.equal(verdict([c(0.725), c(0.725)], 30).sure, false); assert.equal(verdict([c(0.76), c(0.76)], 30).sure, true);
  assert.equal(verdict([]).sure, false); assert.equal(verdict([[]]).best, null);
});
test('une partition ajoutée se reconnaît aussi', () => {
  const mine = entry('à moi', shapeOf(buildSong(piece('elise')).notes.map((n) => ({ ...n })))), v = hear(sound('elise', 0, 20), index.filter((p) => p.id !== 'elise').concat(mine));
  assert.equal(v.best, 'à moi'); assert.ok(v.sure);
});
test('l’index se relit comme il a été écrit', () => {
  const C = shapeOf([{ t: 0, end: 5, midi: 60, hand: 'R' }, { t: 5, end: 9, midi: 67, hand: 'L' }]), [p] = unpack(pack([['a', C]], { a: 0.01 }).buffer);
  assert.equal(p.common, 0.01); C.forEach((v, i) => assert.ok(Math.abs(v - p.at[1].fine[i]) < 0.12));
});
test('l’écoute suit l’horloge et saute le silence du début', () => {
  const tape = new Tape(48000, 8192), quiet = new Float32Array(8192), loud = quiet.map((_, i) => Math.sin(i / 10));
  for (let t = 0; t < 2000; t += 50) tape.add(quiet, t);
  assert.equal(tape.secs, 0);
  for (let t = 2000; t <= 12000; t += 130) tape.add(loud, t); // une tablette lente
  assert.ok(Math.abs(tape.secs - 10) < 0.2); assert.equal(tape.cut(0, 5).frames.length, 100);
  assert.deepEqual(looks(10), [[0, 10]]); assert.equal(looks(25), null); assert.equal(looks(80).length, 3); assert.equal(looks(100)[2][1], 100);
  assert.deepEqual(spots(12), [[0, 12]]); for (const s of [30, 65, 300]) for (const [a, b] of spots(s)) assert.ok(a >= 0 && b <= s + 0.01);
});
