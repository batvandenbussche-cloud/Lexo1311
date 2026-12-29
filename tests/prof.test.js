import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { brief, explain, findSongs, hello, reason, reply } from '../js/prof.js';
import { CATALOG } from '../js/catalog.js';
import { decode } from '../js/catalog-format.js';
import { buildSong, nameFr } from '../js/song.js';
import { addFingers } from '../js/fingers.js';
import { Coach, Drill, makePassages } from '../js/coach.js';

const load = (id) => addFingers(buildSong(decode(JSON.parse(fs.readFileSync(new URL(`../assets/pieces/${id}.json`, import.meta.url))))));
const song = load('elise'), coach = new Coach(song, { stats: {} }, 'full'), p = coach.passages[1], me = song.measures[p.a];
coach.remember(p, { a: me.beat, b: me.beat + 1, at: me.beat + 0.5, hand: 'L', m: p.a, v: 2, why: 'slow', wait: 1.8 }, [0, 99]);
const home = { songs: CATALOG }, ctx = { ...home, title: 'Lettre à Élise', by: 'Ludwig van Beethoven', song, measures: song.measures.length, two: true, run: true, weak: coach.weak(), started: true, pct: 12, learned: 1, total: 9, next: 'Continuer' };
const first = (q, c = ctx) => { const r = reply(q, c); return r.acts[0] && `${r.acts[0].do} ${r.acts[0].arg?.m ?? r.acts[0].arg?.spot?.m ?? r.acts[0].arg ?? ''}`.trim(); };

test('il trouve un morceau, même mal écrit ou sous un autre nom', () => {
  for (const [q, id] of [['je veux jouer la lettre a elise', 'elise'], ['joue moi la marche turque', 'marche-turque'], ['campanela', 'campanella'], ['Mets Tetris s’il te plaît', 'korobeiniki'], ['jingle bells', 'vive-le-vent'], ['moonlight sonata 3e mouvement', 'sonate-clair-3'], ['nocturne op 9 numéro 2', 'nocturne-2'], ['Clair de lune', 'clair-de-lune'], ['sonate facile', 'sonate-facile']]) assert.equal(first(q), `open ${id}`, q);
  for (const c of CATALOG) assert.ok(findSongs(c.title, CATALOG).slice(0, 3).some((x) => x.id === c.id), c.title);
  for (const q of ['interstellar', 'champagne coast', 'nuvole bianche', 'Rush E']) { const r = reply(q, ctx); assert.equal(r.kind, 'lost', q); assert.ok(r.song, q); assert.equal(r.acts[0].do, 'import'); }
  // un morceau ajouté par la personne se demande comme les autres
  assert.equal(first('ma chanson bleue', { songs: [...CATALOG, { id: 's1', title: 'Chanson bleue' }] }), 'open s1');
});
test('il dit quoi refaire, et pourquoi', () => {
  const r = reply('qu’est-ce que je dois refaire ?', ctx);
  assert.match(r.text, new RegExp(`Mesure ${p.a + 1}, main gauche`)); assert.match(r.text, /1,8 s/); assert.equal(r.acts[0].do, 'spot');
  assert.equal(reply('pourquoi je bloque', ctx).acts[0].do, 'spot'); assert.equal(hello(ctx).acts[0].do, 'spot');
  assert.match(reply('je dois refaire quoi', { ...home }).text, /Ouvre un morceau/);
  assert.equal(first('reprendre à la mesure 12'), 'measure 11'); assert.equal(first('la main gauche seulement'), 'hand L');
});
test('il comprend les commandes et les questions', () => {
  for (const [q, does] of [['plus lentement', 'speed'], ['enlève le métronome', 'set'], ['recommence', 'again'], ['continue', 'next'], ['stop', 'pause'], ['tu peux me jouer le passage ?', 'model']]) assert.equal(reply(q, ctx).run?.do, does, q);
  assert.deepEqual(reply('mets le métronome', ctx).run.arg, ['metro', true]);
  for (const [q, re] of [['c’est quoi un bémol', /bémol/], ['où est le fa dièse', /droite du Fa/], ['qui est Chopin', /Pologne/], ['j’ai mal au poignet', /médecin/], ['comment coordonner mes deux mains', /Chaque main/], ['c’est quoi une double croche', /^La double croche/]]) assert.match(reply(q, ctx).text, re, q);
  assert.doesNotMatch(reply('j’ai du mal avec la main gauche', ctx).text, /médecin/);
  assert.equal(reply('quelle est la capitale du Japon', ctx).kind, 'lost'); assert.equal(reply('   ', ctx).kind, 'do');
});
test('les explications sont complètes sur tous les morceaux', () => {
  for (const { id } of CATALOG) {
    const s = load(id), on = [...new Set(s.notes.map((n) => n.beat))];
    for (let i = 3; i < on.length - 3; i += 23) for (const hand of ['R', 'L', 'both']) assert.doesNotMatch(explain(reason(s, { a: on[i - 2], b: on[i + 2] + 0.06, at: on[i], hand, m: 0 })).join(' '), /undefined|null|NaN/, id);
  }
  assert.ok(brief(ctx).includes('main gauche') && brief(ctx).length < 9000);
});
test('la même hésitation deux fois de suite : on ne reprend que cet endroit, puis un peu plus large', () => {
  const s = load('elise'), q = makePassages(s).find((x) => x.R && x.L), d = new Drill(s, q, 'both'), a = s.measures[q.a].beat + 1, spot = { a, b: a + 1, at: a + 0.5, hand: 'L', m: q.a, why: 'slow', v: 1.2 }, slow = { pace: 0.3, wait: 2, known: false }, ok = { pace: 0.9, wait: 1, known: true };
  assert.equal(d.push(100, spot, slow).do, 'more');
  assert.equal(d.push(100, spot, slow).do, 'spot'); assert.equal(d.hand, 'L');
  assert.equal(d.push(100, null, slow).do, 'more'); assert.equal(d.push(100, null, ok).do, 'join'); assert.equal(d.push(100, null, ok).do, 'wide'); assert.equal(d.push(100, null, ok).do, 'back');
  assert.equal(d.push(100, null, ok).do, 'dim'); assert.equal(d.push(100, null, ok).do, 'done');
});
test('le lendemain, on commence par ce qui accrochait ; ce qui est réglé est retenu', () => {
  const s = load('elise'), c = new Coach(s, { stats: {} }, 'full'), q = c.passages[0], b = s.measures[q.a].beat, spot = { a: b, b: b + 1, at: b + 0.5, hand: 'R', m: q.a, v: 2, why: 'slow', wait: 2 };
  c.remember(q, spot, [0, 9]);
  assert.equal(c.warm(), null); const w = c.warm(Date.now() + 864e5); assert.equal(w.spot.m, q.a); assert.ok(Math.abs(w.spot.at - spot.at) < 0.01);
  c.remember(q, { ...spot, wait: 0.6 }, [0, 9]);
  assert.equal(c.weak()[0].first, 2); assert.equal(c.weak()[0].last, 0.6); assert.match(reply('je refais quoi, je bloque', { ...ctx, weak: c.weak() }).text, /Tu progresses/);
  for (let i = 0; i < 5; i++) c.remember(q, null, [0, 9]);
  assert.equal(c.weak().length, 0); assert.equal(c.data.ok[0].m, q.a);
});
test('en mineur, les notes portent le nom de la partition', () => {
  assert.deepEqual(song.notes.slice(0, 5).map(nameFr), ['Mi', 'Ré♯', 'Mi', 'Ré♯', 'Mi']);
  assert.ok(!load('sonate-clair-3').notes.some((n) => nameFr(n) === 'Fa𝄪')); assert.ok(!load('menuet-sol').notes.some((n) => nameFr(n) === 'La♯'));
});
test('un arrêt net dans un passage qui vient bien est travaillé avant de passer à la suite', () => {
  const s = load('elise'), q = makePassages(s).find((x) => x.R && x.L), a = s.measures[q.a].beat + 1, ok = { pace: 0.9, wait: 1, known: true }, spot = (wait) => ({ a, b: a + 1, at: a + 0.5, hand: 'R', m: q.a, why: 'slow', v: 1.2, wait });
  const d = new Drill(s, q, 'R'); assert.equal(d.push(100, spot(2.5), ok).do, 'spot'); assert.equal(d.push(100, null, ok).do, 'wide'); assert.equal(d.push(100, null, ok).do, 'back'); assert.equal(d.push(100, spot(2.5), ok).do, 'dim'); assert.equal(d.push(100, null, ok).do, 'done');
  assert.equal(new Drill(s, q, 'R').push(100, spot(0.9), ok).do, 'done');
});
