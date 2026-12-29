import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATALOG } from '../js/catalog.js';
import { buildSong, crossHands } from '../js/song.js';
import { Coach } from '../js/coach.js';
import { band, difficulty, settle } from '../js/level.js';
import { piece } from './piece.js';

const n = (hand, midi, beat, dur) => ({ hand, midi, beat, dur });

test('la main gauche qui passe par-dessus la droite est reconnue', () => {
  // motif de la main droite, basse tenue à la pédale, puis accord aigu écrit sur la portée du haut
  const run = [60, 61, 63, 68, 63, 61, 60, 61, 63, 68].map((m, i) => n('R', m, i * 0.25, 0.24));
  const notes = [n('L', 29, 0, 1.42), n('L', 41, 0, 1.42), ...run, n('R', 75, 1.5, 1.42), n('R', 82, 1.5, 1.42), n('R', 87, 1.5, 1.42)].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  crossHands(notes);
  assert.deepEqual(notes.filter((x) => x.staff).map((x) => [x.midi, x.hand, x.staff]), [[75, 'L', 'R'], [82, 'L', 'R'], [87, 'L', 'R']]);
});

test('un accord que la main atteint ne change pas de main', () => {
  const notes = [n('L', 40, 0, 1), n('R', 60, 0, 1), n('R', 64, 0, 1), n('R', 76, 0, 1)];
  crossHands(notes);
  assert.ok(notes.every((x) => !x.staff));
});

test('une note ne passe pas d’une main à l’autre puis revient', () => {
  const notes = [n('R', 68, 2, 0.25), n('L', 56, 2.25, 0.7), n('L', 68, 2.25, 0.7), n('R', 80, 2.25, 0.25), n('R', 71, 2.5, 0.25), n('R', 68, 2.75, 0.25)];
  crossHands(notes);
  assert.ok(notes.filter((x) => x.midi === 68).every((x) => x.hand === 'R'));
});

test('au clair de lune, les triolets restent à la main droite', () => {
  const s = buildSong(piece('clair-de-lune-b'));
  for (const m of [0, 1, 2, 3, 4, 5]) {
    const L = s.notes.filter((x) => x.m === m && x.hand === 'L'), R = s.notes.filter((x) => x.m === m && x.hand === 'R');
    assert.ok(L.every((x) => x.midi < 50), `mesure ${m + 1}`); assert.ok(R.length >= 12, `mesure ${m + 1}`);
  }
});

// accords plus larges que la main, écrits ainsi par le compositeur et joués arpégés
const ROLLED = { 'prelude-rach': 6, 'prelude-chopin-4': 3, 'etude-revolution': 2, 'ballade-1': 1 };
test('chaque morceau fourni est complet et jouable à deux mains', () => {
  assert.ok(CATALOG.length > 50);
  assert.equal(new Set(CATALOG.map((p) => p.id)).size, CATALOG.length);
  for (const p of CATALOG) {
    assert.ok(fs.existsSync(new URL(`../assets/covers/${p.id}.jpg`, import.meta.url)), `pochette ${p.id}`);
    const s = buildSong(piece(p.id)), wide = [], both = [];
    for (const hand of ['R', 'L']) {
      const N = s.notes.filter((x) => x.hand === hand);
      assert.ok(N.length > 5, `${p.id} : main ${hand}`);
      for (let i = 0; i < N.length;) {
        let j = i; while (j < N.length && N[j].beat - N[i].beat < 0.03) j++;
        const m = N.slice(i, j).map((x) => x.midi);
        if (Math.max(...m) - Math.min(...m) > 16) wide.push(N[i].m + 1);
        if (new Set(m).size > 7) both.push(N[i].m + 1);
        i = j;
      }
    }
    assert.ok(fs.existsSync(new URL(`../assets/scenes/${p.id}.jpg`, import.meta.url)), `peinture ${p.id}`);
    assert.ok(s.bpm >= 25 && s.bpm <= 300, `${p.id} : tempo ${s.bpm}`);
    assert.ok(wide.length <= (ROLLED[p.id] || 0), `${p.id} : trop large aux mesures ${wide}`);
    assert.equal(both.length, 0, `${p.id} : trop de notes aux mesures ${both}`);
    assert.ok(s.notes.every((x) => x.midi >= 21 && x.midi <= 108 && x.end > x.t), p.id);
    assert.equal(new Coach(s, { stats: {} }, 'full').toLearn().length, p.n, p.id);
  }
});

test('la difficulté range les morceaux comme un prof de piano', () => {
  const d = Object.fromEntries(CATALOG.map((p) => [p.id, p.d]));
  const known = Object.fromEntries(fs.readFileSync(new URL('../tools/pieces.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => { const c = l.split('|'); return [c[0], +c[3] || 0]; }));
  for (const p of CATALOG) { assert.ok(p.d >= 0 && p.d <= 100, `${p.id} : ${p.d}`); const m = difficulty(buildSong(piece(p.id))); assert.equal(p.d, settle(m, known[p.id]), p.id); assert.ok(Math.abs(p.d - m) <= 16, `${p.id} : ${m} mesuré, ${p.d} écrit`); assert.equal(p.lv, band(p.d), p.id); }
  for (const l of [['ex-ode', 'menuet-sol', 'elise', 'pathetique', 'clair-de-lune', 'fantaisie-impromptu', 'campanella'], ['arabesque-b', 'sonate-facile', 'marche-turque', 'etude-noires'], ['prelude-chopin-20', 'nocturne-2', 'nocturne-3', 'ballade-1']]) l.reduce((a, b) => { assert.ok(d[a] < d[b], `${a} ${d[a]} < ${b} ${d[b]}`); return b; });
});

test('hors ligne : tous les fichiers dont l’application a besoin sont gardés', () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), sw = read('sw.js'), seen = new Set(), walk = (m) => { if (seen.has(m)) return; seen.add(m); for (const [, x] of read(`js/${m}.js`).matchAll(/(?:from |import\()'\.\/([\w-]+)\.js'/g)) walk(x); };
  walk('app');
  assert.ok(seen.size > 20);
  for (const m of seen) assert.ok(sw.includes(`'${m}'`), `${m} manque dans sw.js`);
});
