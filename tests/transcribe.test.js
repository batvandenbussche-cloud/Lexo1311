// Un enregistrement de piano devient un morceau à jouer.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { agree, alone, pulse, toScore, transcribe } from '../js/transcribe.js';
import { Engine } from '../js/engine.js';
import { cut, join, lift, notes, pieces, total } from '../js/transcribe-fine.js';
import { isSound, third } from '../js/recording.js';
import { buildSong, crowded } from '../js/song.js';
import { piece } from './piece.js';

const file = fs.readFileSync(new URL('../assets/ear.bin', import.meta.url)), weights = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), RATE = 48000;
let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
function strike(out, at, midi, vel) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  for (let h = 1; h < 24 && h * f < 12000; h++) {
    const w = 2 * Math.PI * h * f * Math.sqrt(1 + 0.0004 * h * h) / RATE, a = vel * 0.3 * Math.exp(-h * (0.42 - vel * 0.25)), d = 1 / (RATE * (2.2 * 2 ** ((60 - midi) / 24) / (1 + h * 0.3))), ph = rnd() * 6.28;
    for (let i = 0; i < RATE * 1.2 && at + i < out.length; i++) out[at + i] += a * Math.sin(w * i + ph) * Math.exp(-i * d) * Math.min(1, i / 60);
  }
}

test('un air joué au piano est retrouvé, avec ses instants', () => {
  const tune = [60, 62, 64, 65, 67, 65, 64, 62, 60], x = new Float32Array(RATE * 6).map(() => (rnd() * 2 - 1) * 0.0004);
  tune.forEach((m, i) => strike(x, Math.round(RATE * (0.5 + i * 0.5)), m, 0.6));
  const found = transcribe(x, RATE, weights);
  assert.deepEqual(found.map((n) => n.midi), tune);
  found.forEach((n, i) => { assert.ok(Math.abs(n.t - (0.5 + i * 0.5)) < 0.06, `note ${i} datée de ${n.t.toFixed(2)}`); assert.ok(n.end > n.t && n.vel >= 28 && n.vel <= 112); });
});

// ce que donnerait une écoute parfaite d'une interprétation qui respire
const played = (id, secs) => buildSong(piece(id)).notes.filter((n) => n.t < secs).map((n) => ({ midi: n.midi, t: 0.7 + n.t + 0.15 * Math.sin(n.t / 5) + (rnd() - 0.5) * 0.02, end: 0.7 + n.end, vel: 70 })).sort((a, b) => a.t - b.t);
test('les notes gardent leur place et les accords restent ensemble', () => {
  for (const id of ['elise', 'menuet-sol', 'gymnopedie-1', 'bella-ciao']) {
    const src = played(id, 40), raw = toScore(src), song = buildSong(raw);
    assert.ok(song.notes.length >= src.length * 0.98, `${id} : ${song.notes.length} notes sur ${src.length}`);
    const d0 = song.notes[0].t - src[0].t, off = src.map((n) => Math.min(...song.notes.filter((m) => m.midi === n.midi).map((m) => Math.abs(m.t - n.t - d0)))).sort((a, b) => a - b);
    assert.ok(off[Math.floor(off.length * 0.9)] < 0.09, `${id} : écart de ${off[Math.floor(off.length * 0.9)].toFixed(3)} s`);
    assert.ok(song.notes.every((n) => Number.isFinite(n.t) && n.end > n.t && (n.hand === 'L' || n.hand === 'R')));
    assert.ok([3, 4].includes(raw.timesigs[0].num));
  }
});
test('la pulsation avance toujours, et couvre tout le morceau', () => {
  const src = played('bella-ciao', 40), b = pulse(src);
  assert.ok(b[0] <= src[0].t + 0.06 && b[b.length - 1] >= src[src.length - 1].t);
  b.forEach((t, i) => { if (i) assert.ok(t - b[i - 1] > 0.12, `${b[i - 1]} puis ${t}`); });
});
test('trop peu de notes : pas de morceau', () => { assert.equal(toScore([{ midi: 60, t: 0, end: 1, vel: 60 }]), null); });

test('une note douteuse ne reste que si les deux oreilles l’ont entendue', () => {
  const on = new Float32Array(200 * 88), at = Math.round((1 - (16384 / RATE - 0.115)) * 50); on[at * 88 + 60 - 21] = 0.7;
  const n = (midi, sure) => ({ midi, t: 1, end: 2, vel: 60, sure });
  assert.deepEqual(agree([n(60, 0.5), n(72, 0.5), n(64, 0.95)], on, RATE).map((x) => x.midi), [60, 64]);
  on[at * 88 + 60 - 21] = 0.4; assert.deepEqual(agree([n(60, 0.5), n(60, 0.7)].slice(0, 1), on, RATE), [], 'hésitante pour l’une, faible pour l’autre');
  assert.equal(agree([n(60, 0.7)], on, RATE).length, 1);
});
test('une note comptée deux fois n’en fait qu’une, une vraie répétition reste', () => {
  const on = new Float32Array(200 * 88), n = (t, sure, end = t + 0.05) => ({ midi: 60, t, end, vel: 60, sure });
  const got = agree([n(1, 0.9), n(1.07, 0.85, 1.9), n(2.1, 0.9), n(2.25, 0.9)], on, RATE);
  assert.deepEqual(got.map((x) => x.t), [1, 2.1, 2.25]); assert.equal(got[0].end, 1.9);
  assert.ok(lift(0.8) < 0 && lift(0.02) > 0, 'un son fort est réécouté moins fort, un son faible plus fort');
});
test('les bouts se recollent sans trou, et chaque sommet donne une note', () => {
  const x = new Float32Array(16000 * 25), P = pieces(x), T = total(x);
  assert.ok((P - 1) * 880 < T && P * 880 >= T); assert.equal(cut(x, 0).length, 999 * 160 + 2048);
  const parts = Array.from({ length: P }, () => ({ onset: new Float32Array(880 * 88), offset: new Float32Array(880 * 88), frame: new Float32Array(880 * 88), velocity: new Float32Array(880 * 88).fill(0.5) }));
  // une note à cheval sur deux bouts
  for (let d = -5; d <= 5; d++) { const t = 878 + d, p = parts[Math.floor(t / 880)]; p.onset[(t % 880) * 88 + 39] = 1 - Math.abs(d) / 6; }
  for (let t = 878; t < 960; t++) parts[Math.floor(t / 880)].frame[(t % 880) * 88 + 39] = 0.8;
  const [n, ...rest] = notes(join(parts, T), T);
  assert.equal(rest.length, 0); assert.equal(n.midi, 60); assert.ok(Math.abs(n.t - 8.78) < 0.011 && Math.abs(n.end - 9.6) < 0.05, `${n.t} ${n.end}`);
});
test('un fichier son se reconnaît, un fichier MIDI non', () => {
  const f = (name, type = '') => ({ name, type });
  assert.ok(isSound(f('a.m4a')) && isSound(f('Enregistrement 3.MP3')) && isSound(f('x', 'audio/mpeg')) && isSound(f('film.mov', 'video/quicktime')) && isSound(f('sans nom'), 'ID3\u0004'));
  assert.ok(!isSound(f('a.mid', 'audio/midi')) && !isSound(f('a.mid', 'audio/x-midi')) && !isSound(f('a.musicxml')) && !isSound(f('a.pdf', 'application/pdf')));
});
test('le son ralenti pour le grand réseau garde les graves et n’invente rien', () => {
  const tone = (f) => { const y = third(new Float32Array(48000).map((_, i) => Math.sin(2 * Math.PI * f * i / 48000))); let e = 0; for (let i = 2000; i < 14000; i++) e += y[i] * y[i]; return Math.sqrt(2 * e / 12000); };
  for (const f of [27.5, 440, 4186]) assert.ok(Math.abs(tone(f) - 1) < 0.01, `${f} Hz : ${tone(f)}`);
  for (const f of [9500, 12000, 16000]) assert.ok(tone(f) < 0.005, `${f} Hz : ${tone(f)}`);
});

test('un piano seul se distingue d’une voix ou d’un groupe', () => {
  const T = 200, make = (on1, up1) => { const on = new Float32Array(T * 88), up = new Float32Array(T * 88); for (let i = 0; i < 40; i++) { const k = (i * 7) % 88, t = 3 + i * 4; on[t * 88 + k] = on1(i); for (let d = 0; d < 20 && t + d < T; d++) up[(t + d) * 88 + k] = up1(i + d); } return alone(on, up); };
  assert.ok(make((i) => (i % 5 ? 0.95 : 0.4), (i) => (i % 3 ? 0.95 : 0.5)), 'des attaques franches');
  assert.ok(!make((i) => (i % 4 ? 0.35 : 0.7), () => 0.5), 'que des hésitations');
  assert.ok(!make((i) => (i % 2 ? 0.9 : 0.4), () => 0.6), 'des attaques, mais tout est flou');
});

test('à l’écoute, un morceau écrit d’après un son garde le toucher et les instants du pianiste', () => {
  const heard = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [{ midi: 76, t: 1 + i * 0.6, end: 1.5 + i * 0.6, vel: 96 }, { midi: 52, t: 1.03 + i * 0.6, end: 1.5 + i * 0.6, vel: 40 }]);
  const raw = toScore(heard), song = buildSong({ ...raw, heard: true }), plain = buildSong(toScore(heard)), up = song.notes.filter((n) => n.midi === 76), low = song.notes.filter((n) => n.midi === 52);
  assert.ok(up[3].amp / low[3].amp > 3, `${up[3].amp} ${low[3].amp}`); assert.ok(plain.notes.every((n) => n.amp === undefined && n.at === undefined));
  assert.equal(up[3].beat, low[3].beat, 'à l’écran, un seul accord');
  const played = [], piano = { time: 0, start: async () => {}, note: (m, v, t, d, amp) => { played.push({ m, t, amp }); }, stopAll() {}, click() {} }, eng = new Engine(piano);
  eng.load(song); eng.set({ mode: 'listen' });
  // ce qui sonne allume aussi les touches : la main, la fin et le numéro de chaque note restent connus
  assert.ok(eng.sound.every((n) => n.end > n.t && n.id !== undefined && (n.hand === 'R' || n.hand === 'L')));
  assert.equal(eng.sound.length, song.notes.length); assert.ok(eng.sound.every((n, i, l) => !i || n.t >= l[i - 1].t));
  const a = eng.sound.filter((n) => n.midi === 76)[3], b = eng.sound.filter((n) => n.midi === 52)[3]; assert.ok(b.t - a.t > 0.015 && b.t - a.t < 0.045, `${b.t - a.t}`);
});

test('un morceau écouté tient dans deux mains : les doigts se relèvent, le son continue, et la version moyenne allège', () => {
  // un arrangement très chargé, à la pédale : une basse, un milieu qui se répète, une mélodie en octaves
  const N = []; for (let i = 0; i < 96; i++) { const t = 1 + i * 0.14; N.push({ midi: [56, 61, 64][i % 3], t, end: t + 2.5, vel: 60 }); if (i % 12 === 0) N.push({ midi: 40, t, end: t + 3, vel: 80 }); if (i % 6 === 0) N.push({ midi: 80 + (i / 6) % 5, t, end: t + 1.5, vel: 95 }, { midi: 68 + (i / 6) % 5, t, end: t + 1.5, vel: 90 }); }
  const raw = { ...toScore(N), heard: true };
  for (const level of ['full', 'medium', 'easy']) {
    const s = buildSong(raw, { level }).notes;
    for (const n of s) for (const h of ['L', 'R']) { const on = s.filter((x) => x.hand === h && x.t <= n.t + 0.005 && x.end > n.t + 0.03).map((x) => x.midi); assert.ok(on.length <= 5, `${level} ${n.t} : ${on}`); if (level === 'medium' && on.length) assert.ok(Math.max(...on) - Math.min(...on) <= 16, `${level} ${n.t} : ${on}`); }
  }
  const full = buildSong(raw).notes, mid = buildSong(raw, { level: 'medium' }).notes, has = (l, n) => l.some((x) => x.midi === n.midi && Math.abs(x.beat - n.beat) < 0.01);
  assert.ok(full.some((n) => n.ring > n.end + 0.5), 'le son dure plus que l’appui'); assert.ok(mid.length < full.length * 0.7, `${mid.length} sur ${full.length}`);
  for (const n of full.filter((x) => x.midi >= 80 || x.midi === 40)) assert.ok(has(mid, n), `${n.midi} à ${n.beat}`);
  // une mélodie qui file en croches rapides reste entière
  const tune = Array.from({ length: 40 }, (_, i) => ({ midi: [69, 71, 73, 71][i % 4], t: 1 + i * 0.26, end: 1.24 + i * 0.26, vel: 90 })), fast = { ...toScore(tune), heard: true }; assert.equal(buildSong(fast, { level: 'medium' }).notes.length, buildSong(fast).notes.length);
  assert.ok(crowded(raw)); assert.ok(!crowded(toScore(N.filter((n) => n.midi >= 68))));
});

test('version moyenne d’un morceau entendu : l’accompagnement ne va pas et vient, et aucune basse ne se perd', () => {
  const has = (l, n) => l.some((x) => x.midi === n.midi && Math.abs(x.t - n.t) < 0.02), at = (N) => { const raw = { ...toScore(N), heard: true }; return [buildSong(raw).notes, buildSong(raw, { level: 'medium' }).notes]; };
  // un air à la main droite, une note répétée entre chaque note de l'air : d'un bout à l'autre, la même règle
  for (const step of [0.302, 0.274]) {
    const N = []; for (let i = 0; i < 90; i++) { const t = 1 + i * step; N.push({ midi: [69, 71, 72, 71, 69, 72, 71, 67][i % 8], t, end: t + step, vel: 84 }, { midi: 52, t: t + step / 2, end: t + step, vel: 62 }); if (i % 6 === 0 && (i < 30 || i >= 54)) N.push({ midi: 45 + (i / 6) % 3, t, end: t + 1, vel: 70 }); }
    // les basses se taisent au milieu : la note répétée ne doit ni revenir ni partir pour autant
    const [full, mid] = at(N), pulse = full.filter((n) => n.midi === 52).map((n) => (has(mid, n) ? 1 : 0)), runs = []; for (let i = 6; i + 12 < pulse.length - 6; i += 6) runs.push(pulse.slice(i, i + 12).reduce((a, v) => a + v, 0));
    assert.ok(Math.max(...runs) - Math.min(...runs) <= 3, `${step} : ${runs}`);
    for (const n of full.filter((x) => x.midi > 60 || x.midi < 50)) assert.ok(has(mid, n), `${step} : ${n.midi} à ${n.t.toFixed(2)}`);
  }
  // une valse rapide et chargée : la basse de chaque temps reste, et chaque main n'a que deux touches à la fois
  const W = []; for (let i = 0; i < 60; i++) { const t = 1 + i * 0.32; if (i % 3 === 0) W.push({ midi: 32 + (i / 3) % 5, t, end: t + 0.9, vel: 60 }, { midi: 44 + (i / 3) % 5, t, end: t + 0.9, vel: 74 }); else W.push({ midi: 55, t, end: t + 0.3, vel: 60 }, { midi: 60, t, end: t + 0.3, vel: 60 }, { midi: 63, t, end: t + 0.3, vel: 60 }); W.push({ midi: 77 + (i % 4), t, end: t + 0.3, vel: 90 }, { midi: 68, t: t + 0.16, end: t + 0.3, vel: 70 }); }
  const [full, mid] = at(W); assert.ok(mid.length < full.length);
  for (let i = 0; i < 60; i += 3) { const t = full[0].t + i * 0.32; assert.ok(mid.some((n) => n.midi < 50 && Math.abs(n.t - t) < 0.06), `basse ${i / 3}`); }
  for (const n of full.filter((x) => x.midi > 76)) assert.ok(has(mid, n), `air à ${n.t.toFixed(2)}`);
  for (const n of mid) for (const h of ['L', 'R']) assert.ok(mid.filter((x) => x.hand === h && Math.abs(x.t - n.t) < 0.02).length <= 2);
});
