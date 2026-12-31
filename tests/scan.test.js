import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { read, toRaw } from '../js/scan.js';
import { eights, eye, flatten, prepare, SPACE, spaceOf, turn, upright } from '../js/scan-eye.js';
import { isPage, wordsOf } from '../js/scan-pages.js';
import { buildSong } from '../js/song.js';

// une page du domaine public : les signes lus dessus, et les vraies notes du fichier MIDI de la même partition
const page = JSON.parse(fs.readFileSync(new URL('./page.json', import.meta.url)));
const signs = page.signs.map(([c, p, q, x, y, w, h, pos, stem, voice, grace, whole]) => ({ c: page.names[c], p, q, x, y, w, h, pos, stem, voice, grace: !!grace, whole: !!whole }));
const same = (notes, truth) => { const left = truth.map((n) => [...n]); let ok = 0; for (const n of notes) { const i = left.findIndex(([b, m]) => m === n.midi && Math.abs(b - n.beat) < 0.06); if (i >= 0) { left.splice(i, 1); ok++; } } return ok; };
const picture = () => { const px = gunzipSync(Buffer.from(page.img.gz, 'base64')), { w, h } = page.img, data = new Float32Array(w * h); for (let i = 0; i < data.length; i++) data[i] = ((px[i >> 1] >> ((i & 1) * 4)) & 15) / 15; return { data, w, h }; };

test('une page lue donne les notes de la partition, au bon moment, dans la bonne main', () => {
  const r = read([signs]), raw = toRaw(r, { bpm: 60 }), all = raw.tracks.flatMap((t) => t.notes);
  assert.equal(r.ms.length, 13); assert.deepEqual(r.doubt, []); assert.equal(raw.tracks.length, 2); assert.equal(raw.keysigs[0].fifths, -3);
  assert.ok(same(all, page.notes) >= page.notes.length * 0.98, `${same(all, page.notes)} sur ${page.notes.length}`); assert.ok(all.length <= page.notes.length * 1.02);
  const song = buildSong(raw, { hands: ['R', 'L'] }), mean = (h) => { const l = song.notes.filter((n) => n.hand === h); return l.reduce((a, n) => a + n.midi, 0) / l.length; };
  assert.equal(song.measures.length, 13); assert.ok(mean('R') > mean('L') + 12); assert.ok(song.notes.every((n) => n.end > n.t));
});

test('une ligne de chant au-dessus du piano n’entre pas dans les notes à jouer', () => {
  // la première ligne de piano, et la portée de chant posée au-dessus d'elle
  const top = signs.filter((o) => o.c === 'grpSym_brace').sort((a, b) => a.y - b.y)[0], mine = signs.filter((o) => Math.abs(o.y - top.y) < top.h / 2 + 5 * SPACE), up = 14 * SPACE;
  const treble = mine.filter((o) => o.y < top.y && o.c !== 'grpSym_brace').map((o) => ({ ...o, y: o.y - up })), alone = read([mine]), sung = read([[...mine, ...treble]]);
  const list = (r) => toRaw(r).tracks.map((t) => t.notes.map((n) => `${n.beat.toFixed(2)} ${n.midi}`));
  assert.ok(alone.ms.length > 2); assert.deepEqual(list(sung), list(alone));
});

test('une page de travers est redressée, une page couchée est retournée', () => {
  const p = picture(), bent = { data: new Float32Array(p.w * p.h).fill(1), w: p.w, h: p.h };
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) { const v = y - 0.03 * (x - p.w / 2) - 14 * Math.sin((x / p.w) * Math.PI), k = Math.floor(v), t = v - k; if (k >= 0 && k + 1 < p.h) bent.data[y * p.w + x] = p.data[k * p.w + x] * (1 - t) + p.data[(k + 1) * p.w + x] * t; }
  // une ligne de portée droite reste sur la même rangée : la rangée la plus noire l'est beaucoup plus
  const black = (i) => { let m = 0; for (let y = 0; y < i.h; y++) { let s = 0; for (let x = 0; x < i.w; x++) s += 1 - i.data[y * i.w + x]; m = Math.max(m, s / i.w); } return m; };
  assert.ok(black(bent) < 0.45 * black(p)); assert.ok(black(flatten(bent)) > 0.62 * black(p) && black(flatten(bent)) > 1.6 * black(bent), `${black(flatten(bent))} contre ${black(p)}`);
  assert.ok(Math.abs(spaceOf(p) - SPACE) < 0.5); assert.equal(upright(p), p); assert.deepEqual([upright(turn(p)).w, upright(turn(p)).h], [p.w, p.h]); assert.deepEqual([upright(turn(turn(turn(p)))).w, upright(turn(turn(turn(p)))).h], [p.w, p.h]);
  const four = turn(turn(turn(turn(p)))); assert.deepEqual([four.w, four.h], [p.w, p.h]); assert.ok(four.data.every((v, i) => v === p.data[i]));
});

test('le « 8 » suivi de tirets fait jouer une octave plus haut, un titre non', () => {
  const w = 700, h = 120, blank = () => ({ data: new Float32Array(w * h).fill(1), w, h }), dot = (p, x, y) => { p.data[y * w + x] = 0; };
  const ring = (p, cx, cy, r) => { for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) { const d = Math.hypot(x, y * 1.05); if (d > r - 2.2 && d < r + 0.6) dot(p, cx + x, cy + y); } };
  const eight = (dashes) => { const p = blank(); ring(p, 60, 52, 5); ring(p, 60, 63, 6); if (dashes) for (let x = 84; x < 500; x += 13) for (let k = 0; k < 7; k++) { dot(p, x + k, 57); dot(p, x + k, 58); } return p; };
  const [o] = eights(eight(true), []); assert.equal(o?.c, 'octave_8'); assert.ok(o.x - o.w / 2 < 60 && o.x + o.w / 2 > 480); assert.deepEqual(eights(eight(false), []), []);
});

test('le titre et le tempo d’un PDF, et ce qu’on reconnaît comme une page', () => {
  const it = (str, size, x, y) => ({ str, transform: [size, 0, 0, size, x, 842 - y] });
  assert.deepEqual(wordsOf([it('Sous-titre', 14, 256, 81), it('Un air', 22, 224, 59), it('\ue1d5', 20, 100, 110), it('= 120', 12, 112, 110)], 842), { title: 'Un air', bpm: 120 });
  assert.equal(wordsOf([it('\ue1d5\ue1e7', 20, 100, 110), it('= 60', 12, 118, 110)], 842).bpm, 90); assert.equal(wordsOf([it('Un air', 22, 224, 59)], 842, 'score_12345').title, 'Un air'); assert.equal(wordsOf([it('Autre', 22, 224, 59)], 842, 'Für Elise').title, 'Für Elise');
  for (const [n, t, ok] of [['a.pdf', '', true], ['IMG_1.HEIC', '', true], ['x', 'image/jpeg', true], ['a.mid', 'audio/midi', false], ['a.mxl', '', false]]) assert.equal(isPage({ name: n, type: t }), ok, n);
});

test('de l’image aux notes, avec le vrai lecteur', { timeout: 60000 }, async () => {
  const at = new URL('../assets/', import.meta.url), ort = await import(new URL('ecoute/ort.wasm.min.mjs', at)); ort.env.wasm.wasmPaths = new URL('ecoute/', at).href; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  const file = (f) => new Uint8Array(fs.readFileSync(new URL(`scan/${f}`, at))), look = await eye(ort, file('regard.onnx'), file('juge.onnx'), JSON.parse(fs.readFileSync(new URL('scan/signes.json', at))));
  const seen = await look(prepare(picture()).img), all = toRaw(read([seen])).tracks.flatMap((t) => t.notes), end = Math.max(...all.map((n) => n.beat)), truth = page.notes.filter(([b]) => b <= end + 0.01);
  assert.ok(truth.length > 40); assert.ok(same(all, truth) >= truth.length * 0.97, `${same(all, truth)} sur ${truth.length}`); assert.ok(all.length <= truth.length * 1.03);
});
