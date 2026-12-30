import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi } from '../js/midi-file.js';
import { buildSong, buildSteps, spell, nameFr, defaultHands } from '../js/song.js';
import { Engine } from '../js/engine.js';
import { Detector, BUFFER } from '../js/dsp.js';
import { piece } from './piece.js';

const u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const track = (b) => [0x4d, 0x54, 0x72, 0x6b, ...u32(b.length), ...b];
const midi = (...tracks) => new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, 0, 96, ...tracks.flatMap(track)]).buffer;

test('lit un MIDI : tempo, mesure, armure, running status et pédale', () => {
  const s = buildSong(parseMidi(midi(
    [0, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, 0, 0xff, 0x58, 4, 6, 3, 24, 8, 0, 0xff, 0x59, 2, 0xfb, 0, 0, 0x90, 73, 80, 96, 73, 0, 0, 72, 80, 96, 72, 0, 0, 0xff, 0x2f, 0],
    [0, 0xb0, 64, 127, 0, 0x90, 48, 80, 48, 48, 0, 0x81, 0x10, 0xb0, 64, 0, 0, 0xff, 0x2f, 0])));
  assert.equal(s.measures[0].num, 6); assert.equal(s.measures[0].len, 3); assert.equal(s.measures[0].fifths, -5);
  const [bass, db, c] = s.notes;
  assert.equal(nameFr(db), 'Ré♭'); assert.equal(db.hand, 'R'); assert.equal(bass.hand, 'L');
  assert.equal(c.t, 1); assert.equal(bass.end, 0.5); assert.equal(bass.ring, 0.5 + 144 / 96);
});
test('refuse un fichier qui n’est pas du MIDI', () => assert.throws(() => parseMidi(new Uint8Array(40).buffer), /MIDI/));
test('orthographe des notes selon l’armure', () => {
  assert.equal(nameFr(spell(61, -5)), 'Ré♭'); assert.equal(nameFr(spell(61, 4)), 'Do♯'); assert.equal(nameFr(spell(66, 0)), 'Fa♯'); assert.equal(nameFr(spell(70, 0)), 'Si♭');
});
test('sépare les mains d’une piste unique', () => {
  const raw = piece('ex-ode'), one = { ...raw, tracks: [{ name: '', notes: raw.tracks.flatMap((t) => t.notes) }] };
  assert.deepEqual(defaultHands(one), ['auto']);
  const s = buildSong(one);
  assert.ok(s.notes.filter((n) => n.hand === 'L').every((n) => n.midi <= 55));
  assert.ok(s.notes.filter((n) => n.midi >= 60).every((n) => n.hand === 'R'));
});
test('les niveaux allègent le morceau', () => {
  const n = (level) => buildSong(piece('ex-prelude'), { level }).notes.length;
  assert.ok(n('easy') < n('medium') && n('medium') < n('full'));
});

const setup = (mode, extra = {}) => {
  const piano = { time: 0, note() { this.count = (this.count || 0) + 1; }, click() {}, stopAll() {} };
  let end = null;
  const e = new Engine(piano, { end: (r) => { end = r; } });
  e.load(buildSong(piece('ex-ode')));
  e.set({ mode, ...extra });
  const run = (s, each) => { for (let i = 0; i < s * 50; i++) { piano.time += 0.02; e.frame(); each?.(); } };
  return { e, piano, run, end: () => end };
};
test('mode attente : attend, signale l’erreur, avance sur la bonne note', () => {
  const { e, run, end } = setup('learn', { hands: 'R' });
  e.play(); run(3);
  assert.equal(e.stepIdx, 0);
  assert.equal(e.noteOn(65, 'midi'), 'wrong');
  assert.equal(e.noteOn(64, 'midi'), 'hit');
  assert.equal(e.stepIdx, 1);
  run(60, () => { for (const m of [...e.need]) e.noteOn(m, 'midi'); });
  assert.equal(end().total, e.steps.length);
  assert.equal(end().ok, e.steps.length - 1);
});
test('mode rythme : 100 % si tout est joué, on attend si rien ne vient, et l’autre main est jouée par l’appli', () => {
  const a = setup('play', { hands: 'R' });
  a.e.play();
  const mine = [...a.e.mine];
  a.run(45, () => { while (mine[0] && mine[0].t <= a.e.pos) a.e.noteOn(mine.shift().midi, 'midi'); });
  assert.equal(a.end().score, 100); assert.equal(a.end().wrong, 0);
  assert.equal(a.piano.count, a.e.others.length);
  const b = setup('play', { hands: 'R' }); b.e.play(); b.run(45);
  assert.equal(b.end(), null); assert.ok(b.e.held); assert.equal(b.e.result().score, 0);
});
test('boucle : rejoue le passage sans en sortir', () => {
  const { e, run } = setup('listen', { loop: [1, 2] });
  e.play(); run(30, () => assert.ok(e.pos >= e.startT - 0.01 && e.pos <= e.endT + 0.05));
  assert.ok(e.playing);
});

test('micro : reconnaît un accord et refuse le demi-ton voisin', () => {
  const sr = 44100, tone = (ms) => { const o = new Float32Array(sr * 1.4); for (const m of ms) { const f = 440 * 2 ** ((m - 69) / 12); for (let h = 1; h <= 7; h++) for (let i = 0; i < sr * 0.7; i++) o[i + sr * 0.6 | 0] += 0.12 / h ** 1.2 * Math.exp(-i / sr * (1 + h)) * Math.sin(2 * Math.PI * f * h * i / sr) * Math.min(1, i / 200); } for (let i = 0; i < o.length; i++) o[i] += (Math.random() - 0.5) * 6e-4; return o; };
  const hear = (played, wanted) => { const d = new Detector(sr), pcm = tone(played), got = new Set(); for (let t = 0.4; t < 1.3; t += 0.02) { const e = Math.round(t * sr); for (const m of d.process(pcm.subarray(e - BUFFER, e), t, wanted.filter((x) => !got.has(x))).hits) got.add(m); } return got; };
  assert.deepEqual([...hear([48, 64, 67], [48, 64, 67])].sort(), [48, 64, 67]);
  for (const m of [40, 52, 60, 69, 76, 88]) { assert.equal(hear([m], [m]).size, 1, `note ${m}`); assert.equal(hear([m + 1], [m]).size, 0, `voisine de ${m}`); }
});

test('câble : messages groupés, répétés ou parasites, et fausse prise de l’iPad', async () => {
  const { MidiInput } = await import('../js/inputs.js'), log = [], inp = { name: 'Clavinova', state: 'connected' }, net = { name: 'Network Session 1' };
  Object.defineProperty(globalThis.navigator, 'requestMIDIAccess', { value: async () => ({ inputs: new Map([['n', net], ['p', inp]]) }), configurable: true });
  const m = new MidiInput((n, v) => log.push([n, v]), (n) => log.push([n]), () => {});
  assert.deepEqual(await m.start(), ['Clavinova']);
  inp.onmidimessage({ data: [0x90, 60, 80, 64, 70] }); inp.onmidimessage({ data: [0xfe] }); inp.onmidimessage({ data: [0x93, 60, 0, 0xf8, 0x83, 64, 10] }); inp.onmidimessage({ data: [0xb0, 64, 127] });
  assert.deepEqual(log, [[60, 80], [64, 70], [60], [64]]);
});

test('micro : pas d’erreur d’octave, bon nom de note, et une voix n’est pas une touche', () => {
  const sr = 44100, N = sr * 1.4, zero = () => new Float32Array(N).map((_, i) => ((i * 7919) % 1000 / 1000 - 0.5) * 0.0006);
  const key = (m) => { const o = zero(), f = 440 * 2 ** ((m - 69) / 12); for (let i = sr * 0.7 | 0; i < N; i++) { const t = i / sr - 0.7; for (let h = 1; h < 9 && f * h < 9000; h++) o[i] += 0.06 * Math.min(1, t * 200) * Math.exp(-t * (1 + h * 0.6)) * Math.sin(2 * Math.PI * f * h * Math.sqrt(1 + 0.0003 * h * h) * t) / h; } return o; };
  const run = (pcm, wanted) => { const d = new Detector(sr), hits = [], heard = []; for (let t = 0.4; t < 1.38; t += 0.02) { const e = Math.round(t * sr), r = d.process(pcm.subarray(e - BUFFER, e), t, wanted); hits.push(...r.hits); if (r.heard !== null) heard.push(r.heard); } return { hits, heard }; };
  for (const m of [45, 52, 55, 60, 64]) { const p = key(m); assert.equal(run(p, [m]).hits[0], m); assert.equal(run(p, [m + 12]).hits.length, 0, `octave de ${m}`); assert.equal(run(p, [m + 19]).hits.length, 0, `quinte de ${m}`); assert.equal(run(p, []).heard[0], m, `nom de ${m}`); }
  // une voix : la hauteur glisse (une seule méprise tolérée, là où elle se fige un instant)
  const v = zero(); let ph = 0;
  for (let i = sr * 0.5 | 0; i < N; i++) { const t = i / sr - 0.5; ph += 2 * Math.PI * (190 + 60 * Math.sin(t * 9)) / sr; for (let h = 1; h < 14; h++) v[i] += 0.05 * Math.abs(Math.sin(t * 7)) * Math.sin(ph * h) / h; }
  assert.ok(run(v, []).heard.length <= 1, 'voix');
});

test('la sauvegarde contient tout et ne remplace jamais une version plus récente', async () => {
  const store = await import('../js/store.js');
  await store.put({ id: 'a', title: 'A', data: new Uint8Array([1, 2, 250]).buffer, stats: { whole: 0.5 }, opt: {} });
  const text = store.backup(), old = store.get('a').u;
  store.get('a').stats.whole = 0.9; store.get('a').u = old + 5;
  assert.equal(await store.restore(text), 0); assert.equal(store.get('a').stats.whole, 0.9);
  await store.del('a'); assert.equal(store.all().length, 0);
  assert.equal(await store.restore(text), 1); assert.deepEqual([...new Uint8Array(store.get('a').data)], [1, 2, 250]); assert.equal(store.get('a').stats.whole, 0.5);
  await assert.rejects(store.restore('{"x":1}'));
});

test('rien, dans le code, qu’un iPad de 2021 ne sache pas lire', async () => {
  const fs = await import('node:fs'), dir = new URL('../js/', import.meta.url);
  // une seule de ces écritures, et l'application entière ne s'ouvre pas, ou casse en route
  const no = [/\(\?<[=!]/, /\.at\(/, /\.findLast/, /structuredClone\(/, /\.(toSorted|toReversed|toSpliced)\(/, /Object\.(groupBy|hasOwn)\(/];
  for (const f of fs.readdirSync(dir)) { const src = fs.readFileSync(new URL(f, dir), 'utf8'); for (const r of no) assert.ok(!r.test(src), `${f} : ${r}`); }
});

test('un fichier d’orchestre : la partie de piano, ou la mélodie et la basse', async () => {
  const { waysToPlay, instrument, shops } = await import('../js/tracks.js');
  const line = (ch, prog, midis, each = 48) => [0, 0xc0 | ch, prog, ...Array.from({ length: Math.floor(1536 / each) }, (_, i) => midis[i % midis.length]).flatMap((c) => [...[c].flat().flatMap((m) => [0, 0x90 | ch, m, 80]), ...[c].flat().flatMap((m, j) => [j ? 0 : each, 0x80 | ch, m, 0])]), 0, 0xff, 0x2f, 0];
  const raw = parseMidi(midi(line(0, 33, [36, 38]), line(1, 1, [[60, 64, 67], [48, 55]]), line(3, 87, [72, 74, 76]), line(5, 25, [[50, 57, 62]], 12), line(9, 0, [35, 38], 12), line(6, 89, [[60, 64, 67]], 96)));
  assert.deepEqual(raw.tracks.map(instrument), ['Basse', 'Piano', 'Synthé soliste', 'Guitare', 'Nappe de synthé']);
  assert.deepEqual(waysToPlay(raw), { piano: ['none', 'auto', 'none', 'none', 'none'], song: ['L', 'none', 'R', 'none', 'none'] });
  // un piano ordinaire ne change pas ; un piano écrit en quatre voix les garde toutes
  assert.equal(waysToPlay(parseMidi(midi(line(0, 0, [72]), line(0, 0, [48])))), null);
  assert.deepEqual(waysToPlay(parseMidi(midi(line(0, 0, [72]), line(1, 0, [64]), line(2, 0, [48]), line(3, 0, [40])))), { piano: ['R', 'R', 'L', 'L'], song: null });
  assert.ok(shops('Birds & Co').some((s) => s.url.endsWith('q=Birds%20%26%20Co')));
});

test('clavier affiché : assez large pour se repérer, commence par un Do, contient toujours les notes à jouer', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };
  const { View } = await import('../js/view.js');
  const at = (m) => Math.floor(m / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][m % 12];
  for (const [w, least] of [[390, 15], [820, 22], [1180, 29], [1500, 36]]) for (let lo = 21; lo <= 108; lo++) for (const size of [0, 7, 12, 19, 26, 40, 87]) {
    const hi = Math.min(108, lo + size), v = Object.create(View.prototype); v.w = w;
    const [a, b] = v.span(lo, hi);
    assert.ok(b - a >= least && a >= at(21) && b <= at(108) + 1, `${w} ${lo}-${hi} : ${a}-${b}`);
    assert.ok(a <= at(lo) && b >= at(hi) + 1, `${w} ${lo}-${hi} : la note est hors du clavier`);
  }
  const v = Object.create(View.prototype); v.w = 390;
  assert.equal(v.span(72, 76)[0] % 7, 0);
  v.near = () => true; assert.equal(v.span(60, 64)[1] - v.span(60, 64)[0], 10); // sur l’écran, touches larges
});
