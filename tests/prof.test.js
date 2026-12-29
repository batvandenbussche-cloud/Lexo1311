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
  for (const [q, does] of [['plus lentement', 'speed'], ['enlève le métronome', 'set'], ['recommence', 'again'], ['reprends au début', 'again'], ['continue', 'resume'], ['stop', 'pause'], ['tu peux me jouer le passage ?', 'model']]) assert.equal(reply(q, ctx).run?.do, does, q);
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
test('il connaît la séance, le par cœur, l’allure et le rythme', () => {
  assert.equal(reply('lance ma séance', ctx).run?.do, 'session'); assert.equal(reply('séance', { ...ctx, over: true }).run?.do, 'next'); assert.match(reply('c’est quoi une séance ?', ctx).text, /quart d’heure/);
  assert.equal(first('l’application va trop vite'), 'way'); assert.equal(first('je veux apprendre plus lentement', { ...ctx, run: false }), 'way'); assert.equal(reply('trop vite', ctx).run?.do, 'speed'); assert.equal(first('trop vite', { ...ctx, run: false }), 'way');
  for (const [q, re] of [['comment apprendre par cœur', /s’efface/], ['je n’arrive pas à jouer en rythme', /une seule touche/], ['comment jouer plus beau', /chanter la mélodie/], ['comment faire ressortir la mélodie', /chanter la mélodie/], ['je suis fatigué', /Arrête-toi/], ['c’est quoi les nuances', /^Les nuances/]]) assert.match(reply(q, ctx).text, re, q);
  assert.match(reply('est-ce que je le sais par cœur', { ...ctx, hearts: 3 }).text, /3 passages par cœur/); assert.match(reply('où j’en suis', { ...ctx, hearts: 1, due: 2 }).text, /un su par cœur.*2 passages sont à rejouer/);
});
test('il remarque ce qui revient d’un morceau à l’autre, et propose un exercice', () => {
  const h = { kind: 'leap', hand: 'L', rate: 0.33, usual: 0.1, seen: 40, w: 1 }, c = { ...ctx, habits: [h] };
  const r = reply('qu’est-ce que je rate souvent ?', c); assert.match(r.text, /les grands sauts à la main gauche/); assert.deepEqual(r.acts[0].arg, { kind: 'leap', hand: 'L' });
  assert.match(reply('mes points faibles', ctx).text, /pas encore assez entendu/);
  assert.deepEqual(reply('donne-moi un exercice', c).acts[0].arg, { kind: 'leap', hand: 'L' }); assert.deepEqual(reply('un exercice pour les accords de la main gauche', c).acts[0].arg, { kind: 'chord', hand: 'L' }); assert.equal(reply('un exercice', ctx).acts.length, 3);
  assert.deepEqual(reply('un exercice pour le passage du pouce', ctx).acts[0].arg, { kind: 'thumb', hand: 'R' }); assert.deepEqual(reply('un exercice pour les deux mains', ctx).acts[0].arg, { kind: 'both', hand: null });
  assert.match(brief(c), /les grands sauts à la main gauche/); assert.equal(first('un morceau un peu plus dur', { ...ctx, harder: [{ id: 'gymnopedie-1' }] }), 'open gymnopedie-1');
  assert.equal(first('qu’est-ce que je dois refaire'), `spot ${p.a}`);
});
test('une octave se dit comme une octave', () => {
  const s = load('clair-de-lune-b'), n = s.notes.filter((x) => x.hand === 'L'), at = n[4].beat, r = explain(reason(s, { a: at - 1, b: at + 1, at, hand: 'L', m: 1 })).join(' '); assert.match(r, /^Une octave, d’un .+ à l’autre/);
});

test('en plein exercice : continuer, passer, ou laisser le passage. Sur la page du morceau, les mêmes mots font avancer', () => {
  const run = { ...ctx, run: true }, page = { ...ctx, run: false }, does = (q, c) => { const r = reply(q, c).run; return r && `${r.do}${r.arg === undefined ? '' : ` ${r.arg}`}`; };
  for (const q of ['continue', 'on continue', 'on reprend', 'reprends', 'je veux travailler ce passage']) assert.equal(does(q, run), 'resume', q);
  for (const q of ['passe', 'on passe', 'suivant', 'la suite', 'passe à la suite', 'je veux passer']) assert.equal(does(q, run), 'skip', q);
  for (const q of ['passage suivant', 'passe au passage suivant', 'saute ce passage', 'laisse ce passage', 'change de passage', 'va au prochain passage']) assert.equal(does(q, run), 'skip true', q);
  for (const q of ['continue', 'passe', 'suivant', 'passage suivant', 'saute ce passage', 'recommence', 'on reprend']) assert.equal(does(q, page), 'next', q);
});
test('« trop vite » ralentit tout de suite, « trop lent » accélère, et l’allure se change à part', () => {
  const run = { ...ctx, run: true }, speed = (q) => reply(q, run).run?.arg;
  for (const q of ['ça va trop vite', 'c’est trop rapide', 'moins vite', 'ralentis']) assert.ok(speed(q) < 0, q);
  for (const q of ['ça va trop lentement', 'c’est trop lent', 'plus vite', 'accélère']) assert.ok(speed(q) > 0, q);
  assert.equal(first('l’application va trop vite', run), 'way'); assert.equal(reply('ça va trop vite', { ...ctx, run: false }).acts[0].do, 'way');
});
test('un numéro de mesure ou de passage passe avant tout le reste', () => {
  for (const q of ['fais-moi un exercice sur la mesure 12', 'je me trompe toujours à la mesure 12', 'travailler la main gauche à la mesure 12', 'j’ai souvent du mal mesure 12']) { const a = reply(q, ctx).acts[0]; assert.equal(a.do, 'measure', q); assert.equal(a.arg.m, 11, q); }
  assert.equal(reply('la main gauche à la mesure 12', ctx).acts[0].arg.hand, 'L');
  const c = { ...ctx, passages: 5 }; assert.deepEqual(reply('va au passage 4', c).acts.map((a) => [a.do, a.arg]), [['passage', { i: 3 }]]);
  assert.deepEqual(reply('écoute le passage 4', c).acts.map((a) => a.arg.step), ['listen', undefined]); assert.equal(reply('passage 9', c).acts.length, 0);
  // jouer un passage n'est pas l'écouter
  assert.equal(reply('joue-moi ce passage', c).run?.do, 'model'); assert.notEqual(reply('je joue mal ce passage', c).run?.do, 'model');
});

test('un passage trop dur : dire où ça accroche, et pouvoir le laisser pour plus tard', () => {
  const run = { ...ctx, run: true }, calm = { ...run, weak: [] };
  for (const q of ['ce passage est trop dur', 'c’est trop compliqué', 'je n’y arrive pas à ce passage', 'je bloque ici']) {
    assert.equal(reply(q, run).acts[0].do, 'spot', q); assert.equal(reply(q, run).acts.at(-1).do, 'skip', q); assert.deepEqual(reply(q, calm).acts.map((a) => a.do), ['skip'], q);
  }
  assert.ok(!reply('je bloque ici', { ...ctx, run: false }).acts.some((a) => a.do === 'skip'));
  assert.equal(first('où est-ce que je me trompe ?'), first('où je bloque ?')); assert.match(reply('c’est quoi un passage ?', ctx).text, /phrase/); assert.match(reply('c’est quoi le passage du pouce ?', ctx).text, /pouce/);
});

test('« c’est plus dur » est une plainte, « un morceau plus dur » est une demande', () => {
  const c = { ...ctx, harder: [{ id: 'gymnopedie-1' }] };
  for (const q of ['un morceau un peu plus dur', 'trouve-moi un morceau un peu plus dur', 'quelque chose de plus difficile', 'plus dur', 'encore plus dur stp', 'est-ce que tu as un morceau plus dur ?', 'tu as plus dur ?', 'je veux plus difficile', 'à mon niveau', 'quel morceau est à mon niveau ?', 'quels morceaux sont à mon niveau ?', 'quels morceaux sont plus durs ?', 'montre-moi les morceaux plus durs', 'propose-moi des morceaux un peu plus compliqués', 'j’ai envie de plus dur']) assert.equal(first(q, c), 'open gymnopedie-1', q);
  const calm = { ...c, weak: [] };
  for (const q of ['la main gauche est plus difficile', 'c’est de plus en plus dur', 'ce passage est plus dur que les autres', 'la mesure est plus dure', 'pourquoi c’est plus dur', 'je trouve ça plus dur', 'je trouve ce morceau plus dur', 'c’est un peu plus dur', 'c’est beaucoup plus dur', 'ça devient un peu plus difficile', 'il y a un passage plus dur', 'mon morceau est plus dur', 'je veux travailler la main gauche c’est plus dur']) {
    for (const x of [c, calm]) { const r = reply(q, x); assert.ok(!r.acts.some((a) => a.do === 'open'), q); assert.notEqual(r.kind, 'lost', q); assert.ok(r.acts.length, q); }
  }
  // les plus durs de tous, ce n'est pas la même question
  assert.match(reply('quels sont les morceaux les plus durs ?', c).text, /impressionnants/);
});
test('trop facile, plus facile, une version plus simple : chacun trouve son niveau', () => {
  const calm = { ...ctx, run: false, weak: [], harder: [{ id: 'gymnopedie-1' }] }, run = { ...calm, run: true }, does = (q, c) => reply(q, c).acts.map((a) => a.do), d = (id) => ctx.songs.find((s) => s.id === id)?.d;
  for (const q of ['c’est trop facile', 'trop facile', 'c’est pas dur', 'c’est super facile', 'je m’ennuie']) { assert.deepEqual(does(q, run), ['skip', 'way'], q); assert.equal(does(q, calm)[0], 'way', q); }
  assert.deepEqual(does('pourquoi ce morceau est si dur', ctx), ['spot'], 'il dit où, et pourquoi');
  for (const q of ['ce morceau est trop dur', 'le morceau est dur', 'pourquoi ce morceau est si dur']) for (const c of q.startsWith('p') ? [calm, run] : [calm, run, ctx]) { const l = does(q, c); assert.ok(l.includes('version') && l.includes('way') && !l.includes('open'), `${q} ${l}`); }
  for (const q of ['c’est pas facile', 'c’est pas évident', 'dur', 'j’arrive pas']) { assert.deepEqual(does(q, run), ['skip'], q); assert.ok(does(q, calm).includes('version'), q); }
  for (const q of ['un morceau plus facile', 'je veux un morceau moins dur', 'un morceau pas trop dur', 'tu as quelque chose de plus simple ?']) { const r = reply(q, calm); assert.ok(r.acts.length && r.acts.every((a) => a.do === 'open' && a.arg !== 'sonate-clair-3'), `${q} ${r.text}`); if (d('elise') !== undefined) assert.ok(r.acts.every((a) => d(a.arg) < d('elise')), q); }
  assert.deepEqual(does('une version plus simple', calm), ['version', 'version']); assert.deepEqual(does('simplifie', { ...calm, level: 'medium' }), ['version']); assert.ok(!does('une version plus facile', { ...calm, level: 'easy' }).includes('version')); assert.ok(!does('c’est trop dur', { ...calm, level: 'easy' }).includes('version'));
  assert.deepEqual(reply('la version complète', { ...calm, level: 'easy' }).acts.map((a) => a.arg), ['full']); assert.equal(does('la version complète', calm).length, 0); assert.match(reply('c’est quoi la version moyenne ?', calm).text, /deux notes au plus/);
  // la Sonate facile reste un morceau
  for (const q of ['sonate facile', 'joue la sonate facile']) assert.equal(first(q, calm), 'open sonate-facile', q);
});
