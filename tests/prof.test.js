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
  for (const q of ['interstellar', 'champagne coast', 'nuvole bianche', 'Rush E']) { const r = reply(q, ctx); assert.equal(r.kind, 'lost', q); assert.ok(r.song, q); assert.equal(r.acts[0].do, 'shop'); assert.equal(r.acts[1].do, 'import'); }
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
  for (const [q, re] of [['comment apprendre par cœur', /de plus en plus tard/], ['je n’arrive pas à jouer en rythme', /une seule touche/], ['comment jouer plus beau', /chanter la mélodie/], ['comment faire ressortir la mélodie', /chanter la mélodie/], ['je suis fatigué', /Arrête-toi/], ['c’est quoi les nuances', /^Les nuances/]]) assert.match(reply(q, ctx).text, re, q);
  assert.match(reply('est-ce que je le sais par cœur', { ...ctx, hearts: 3 }).text, /3 passages par cœur/); assert.match(reply('où j’en suis', { ...ctx, hearts: 1, due: 2 }).text, /un su par cœur.*2 passages sont à rejouer/);
});
test('l’aide de l’écran reste, sauf si on lui demande de s’effacer', () => {
  const on = { ...ctx, fade: true };
  // éteinte : il ne promet rien qui s'efface, et propose l'option à qui veut jouer par cœur
  for (const q of ['comment apprendre par cœur', 'est-ce que je le sais par cœur', 'j’oublie tout']) { const r = reply(q, ctx); assert.match(r.text, /reste affiché/, q); assert.ok(r.acts.some((a) => /Effacer/.test(a.label) && reply(a.say, ctx).run.arg.join() === 'fade,true'), q); }
  assert.match(reply('comment apprendre par cœur', on).text, /s’efface un peu plus/); assert.ok(!reply('comment apprendre par cœur', on).acts.some((a) => a.say)); assert.match(reply('est-ce que je le sais par cœur', on).text, /sans aucune aide/);
  assert.match(brief(ctx), /Tout reste affiché/); assert.ok(!/s'efface un peu plus/.test(brief(ctx))); assert.match(brief(on), /L'aide s'efface un peu plus/);
  for (const [q, v] of [['je veux jouer sans l’aide de l’écran', true], ['enlève l’aide de l’écran', true], ['éteins les touches', true], ['remets l’aide de l’écran', false], ['rallume les touches', false], ['je ne veux plus jouer sans aide', false], ['enlève l’option sans aide', false]]) assert.deepEqual(reply(q, ctx).run?.arg, ['fade', v], q);
  assert.match(reply('pourquoi les touches s’éteignent ?', on).text, /option/); assert.deepEqual(reply(reply('les touches ne s’allument plus', on).acts[0].say, on).run.arg, ['fade', false]); assert.match(reply('les touches ne s’allument plus', ctx).text, /Affichage/);
  assert.equal(reply('aide-moi', ctx).run, undefined);
});
test('il remarque ce qui revient d’un morceau à l’autre, et propose un exercice', () => {
  const h = { kind: 'leap', hand: 'L', rate: 0.33, usual: 0.1, seen: 40, w: 1 }, c = { ...ctx, habits: [h] };
  const r = reply('qu’est-ce que je rate souvent ?', c); assert.match(r.text, /les grands sauts à la main gauche/); assert.deepEqual(r.acts[0].arg, { kind: 'leap', hand: 'L' });
  assert.match(reply('mes points faibles', ctx).text, /pas encore assez entendu/);
  assert.deepEqual(reply('donne-moi un exercice', c).acts[0].arg, { kind: 'leap', hand: 'L' }); assert.deepEqual(reply('un exercice pour les accords de la main gauche', c).acts[0].arg, { kind: 'chord', hand: 'L' }); assert.equal(reply('un exercice', ctx).acts.length, 3);
  assert.deepEqual(reply('un exercice pour le passage du pouce', ctx).acts[0].arg, { kind: 'thumb', hand: 'R' }); assert.deepEqual(reply('un exercice pour les deux mains', ctx).acts[0].arg, { kind: 'both', hand: null });
  assert.match(brief(c), /les grands sauts à la main gauche/); assert.equal(first('un morceau un peu plus dur', { ...ctx, harder: [{ id: 'sonate-facile' }] }), 'open sonate-facile');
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
  const c = { ...ctx, harder: [{ id: 'sonate-facile' }] };
  for (const q of ['un morceau un peu plus dur', 'trouve-moi un morceau un peu plus dur', 'quelque chose de plus difficile', 'plus dur', 'encore plus dur stp', 'est-ce que tu as un morceau plus dur ?', 'tu as plus dur ?', 'je veux plus difficile', 'à mon niveau', 'quel morceau est à mon niveau ?', 'quels morceaux sont à mon niveau ?', 'quels morceaux sont plus durs ?', 'montre-moi les morceaux plus durs', 'propose-moi des morceaux un peu plus compliqués', 'j’ai envie de plus dur']) assert.equal(first(q, c), 'open sonate-facile', q);
  const calm = { ...c, weak: [] };
  for (const q of ['la main gauche est plus difficile', 'c’est de plus en plus dur', 'ce passage est plus dur que les autres', 'la mesure est plus dure', 'pourquoi c’est plus dur', 'je trouve ça plus dur', 'je trouve ce morceau plus dur', 'c’est un peu plus dur', 'c’est beaucoup plus dur', 'ça devient un peu plus difficile', 'il y a un passage plus dur', 'mon morceau est plus dur', 'je veux travailler la main gauche c’est plus dur']) {
    for (const x of [c, calm]) { const r = reply(q, x); assert.ok(!r.acts.some((a) => a.do === 'open'), q); assert.notEqual(r.kind, 'lost', q); assert.ok(r.acts.length, q); }
  }
  // les plus durs de tous, ce n'est pas la même question
  assert.match(reply('quels sont les morceaux les plus durs ?', c).text, /impressionnants/);
});
// ce que rend le prof, en court : le premier mot de chaque bouton, avec ce qu'il ouvre
const got = (q, c) => { const r = reply(q, c); assert.notEqual(r.kind, 'lost', q); return r.acts.map((a) => (a.do === 'version' ? a.arg : a.do === 'openAs' ? a.arg.join(':') : a.do)); };
const calm = { ...ctx, run: false, weak: [], harder: [{ id: 'sonate-facile' }], level: 'full', tough: { i: 4, a: 30, b: 37 } }, busy = { ...calm, run: true }, at = (id) => CATALOG.find((s) => s.id === id).d;
const table = (rows) => { for (const [c, want, ...qs] of rows) for (const q of qs) assert.deepEqual(got(q, c), want, `${q} (${c.run ? 'exercice' : 'page'}, ${c.level})`); };
const low = (level, d, more = {}) => ({ ...calm, ...more, level, songs: CATALOG.map((s) => (s.id === 'elise' ? { ...s, d } : s)) }), easy = low('easy', 18), medium = low('medium', 30);
test('trop dur, trop facile : une solution qui va avec ce qui est ouvert', () => {
  const way = ['easy', 'way', 'next'];
  table([
    [calm, way, 'c’est trop dur', 'dur', 'c’est compliqué', 'c’est super chaud', 'c’est pas facile', 'c’est pas évident', 'j’arrive pas', 'je bloque', 'ce morceau est trop dur', 'trop dur ce morceau', 'c’est un morceau trop dur', 'la lettre à Élise est trop dure', 'cette musique est vraiment difficile', 'les accords sont durs', 'c’est de plus en plus dur', 'c’est plus dur qu’avant', 'pourquoi ce morceau est si dur'],
    [busy, ['skip'], 'c’est trop dur', 'dur', 'c’est pas facile', 'j’arrive pas', 'ce passage est trop dur', 'la fin est trop dure', 'la main gauche est trop compliquée'], [busy, ['easy', 'way'], 'ce morceau est trop dur', 'la lettre à Élise est trop dure', 'c’est un morceau trop dur'],
    [{ ...ctx, level: 'full' }, ['spot'], 'pourquoi ce morceau est si dur', 'pourquoi je bloque'], [{ ...ctx, level: 'full' }, ['spot', 'skip'], 'où je bloque dans ce morceau ?', 'où ça coince dans le morceau ?', 'je galère sur ce morceau', 'c’est trop dur'], [calm, ['next'], 'où je bloque dans ce morceau ?', 'j’aime pas ce passage'], [busy, ['skip'], 'j’aime pas ce passage'],
    [calm, ['way', 'open', 'open'], 'c’est trop facile', 'trop facile', 'c’est pas dur', 'c’est super facile', 'je m’ennuie', 'c’est un morceau trop facile', 'ce morceau est trop facile', 'c’est plus si dur', 'c’est pas assez dur'], [busy, ['skip', 'way'], 'c’est trop facile', 'facile', 'c’est pas dur', 'je m’ennuie', 'ce passage est trop facile', 'la main droite est facile'],
    [easy, ['full', 'way', 'open', 'open'], 'c’est trop facile', 'ce morceau est trop facile'], [calm, ['next'], 'c’est plus facile maintenant'], [calm, ['next', 'way'], 'ce passage est trop facile'],
  ]);
  assert.deepEqual(got('c’est trop dur', easy).slice(0, 2), ['way', 'open']);
});
test('une version plus simple, plus complète, ou la moyenne : dans le bon sens, même mal dit', () => {
  table([
    [calm, ['easy', 'medium'], 'une version plus simple', 'une version moins dure', 'je veux une version moins difficile', 'cette version est trop difficile', 'la version est trop dure', 'simplifie', 'il y a trop de notes', 'en plus facile'], [medium, ['easy'], 'une version plus simple', 'simplifie', 'cette version est trop dure'],
    [calm, ['easy'], 'version facile', 'je veux la version facile', 'en facile'], [calm, ['medium'], 'je veux la version moyenne', 'version intermédiaire'], [easy, ['medium'], 'je veux la version moyenne'],
    [easy, ['medium', 'full'], 'une version plus dure', 'une version moins simple', 'une version plus complète', 'cette version est trop facile', 'il manque des notes', 'change de version'], [medium, ['full'], 'une version plus dure', 'cette version est trop facile'], [easy, ['full'], 'la version complète', 'la vraie version', 'reviens à la version complète', 'la version originale'],
    [calm, [], 'la version complète', 'il manque des notes'], [medium, [], 'je veux la version moyenne'], [calm, ['easy', 'medium'], 'je joue quelle version ?'],
  ]);
  for (const q of ['une version plus facile', 'version facile', 'cette version est trop dure']) assert.ok(got(q, easy).every((x) => x === 'open'), q);
  assert.match(reply('c’est quoi la version moyenne ?', calm).text, /deux notes au plus/); assert.match(reply('je joue quelle version ?', easy).text, /^Tu joues la version facile/);
});
test('un morceau plus facile ou plus dur : jamais celui qui est ouvert, jamais dans le mauvais sens', () => {
  const ids = (q, c) => reply(q, c).acts.filter((a) => a.do === 'open').map((a) => a.arg), under = (q, c, d) => { const l = ids(q, c); assert.ok(l.length, q); for (const id of l) assert.ok(at(id) < d && id !== 'elise', `${q} ${id}`); return l; }, over = (q, c, d) => { const l = ids(q, c); assert.ok(l.length, q); for (const id of l) assert.ok(at(id) > d && id !== 'elise', `${q} ${id}`); return l; };
  for (const q of ['un morceau plus facile', 'je veux un morceau moins dur', 'un morceau pas trop dur', 'je veux pas un morceau trop dur', 'tu as quelque chose de plus simple ?', 'un truc plus facile', 'je cherche un morceau qui est plus facile', 'c’est trop dur, donne-moi un morceau plus facile', 'plus facile', 'rends ce morceau plus facile']) for (const [c, d] of [[calm, at('elise')], [easy, 18]]) under(q, c, d);
  for (const q of ['un morceau plus dur', 'plus dur', 'moins facile', 'un morceau pas trop facile', 'quels morceaux sont plus durs ?', 'c’est trop facile, je veux un morceau plus dur']) for (const [c, d] of [[calm, at('elise')], [easy, 18], [{ ...calm, harder: [{ id: 'greensleeves' }] }, at('elise')]]) over(q, c, d);
  // par un compositeur, ou par rapport à un autre morceau
  for (const id of under('un morceau plus facile de Chopin', calm, at('elise'))) assert.match(CATALOG.find((s) => s.id === id).by, /Chopin/); for (const id of over('un morceau plus dur de Chopin', calm, at('elise'))) assert.match(CATALOG.find((s) => s.id === id).by, /Chopin/);
  assert.match(reply('un morceau plus facile de Chopin', easy).text, /Rien de plus facile/); under('un morceau plus facile que la marche turque', calm, at('marche-turque')); over('un morceau plus dur que la marche turque', calm, at('marche-turque'));
  // tout en bas et tout en haut de l'échelle
  const first = { ...calm, title: 'Ode à la joie', by: 'Ludwig van Beethoven' }, last = { ...calm, title: 'La Campanella', by: 'Franz Liszt', harder: [] };
  assert.deepEqual(got('un morceau plus facile', first), ['easy', 'way']); assert.match(reply('un morceau plus facile', first).text, /déjà ce que j’ai de plus facile/); assert.ok(!ids('c’est trop dur', { ...first, level: 'easy' }).length); assert.match(reply('un morceau plus dur', last).text, /déjà le plus dur/);
  assert.equal(reply('le morceau le plus facile', calm).acts[0].arg, 'ex-ode'); assert.match(reply('c’est quoi le plus dur ?', calm).text, /impressionnants/); assert.match(reply('Chopin c’est trop dur', calm).text, /De Frédéric Chopin, les plus abordables/);
});
test('un autre morceau nommé dans la phrase passe avant celui qui est ouvert', () => {
  table([
    [calm, ['marche-turque:easy', 'hear'], 'je veux jouer la marche turque en version facile', 'la marche turque en facile', 'la version simple de la marche turque'], [calm, ['open', 'openAs', 'hear'].map((x) => (x === 'openAs' ? 'marche-turque:easy' : x)), 'la marche turque est facile ?', 'la marche turque est trop dure', 'c’est quel niveau la marche turque ?'],
    [calm, ['sonate-facile:easy', 'hear'], 'la sonate facile en version facile'],
  ]);
  assert.match(reply('la marche turque est facile ?', calm).text, /Marche turque.*niveau avancé, bien plus dur que Lettre à Élise/); assert.match(reply('la lettre à Élise est plus dure que la marche turque ?', calm).text, /^Lettre à Élise.*plus facile que Marche turque/);
  const l = reply('tu as la vraie version de clair de lune ?', calm).acts; assert.ok(l.length && l.every((a) => a.do === 'openAs' && /clair-de-lune|sonate-clair/.test(a.arg[0]) && a.arg[1] === 'full'));
  // la Sonate facile reste un morceau
  for (const q of ['sonate facile', 'joue la sonate facile']) assert.equal(first(q, calm), 'open sonate-facile', q);
});
test('plus facile à un endroit : on reste dans le morceau', () => {
  table([
    [calm, ['next', 'easy'], 'passe à un passage plus facile', 'une mesure plus facile'], [busy, ['skip', 'easy'], 'passe à un passage plus facile', 'plus facile'], [calm, ['easy', 'hand'], 'je voudrais une main gauche plus simple', 'je veux une main gauche plus simple', 'une main droite moins dure'], [easy, ['hand'], 'je voudrais une main gauche plus simple'],
    [calm, [], 'donne-moi un doigté plus simple', 'un rythme plus simple'], [calm, ['passage'], 'c’est quoi le passage le plus dur ?', 'un passage plus dur', 'quel est le passage le plus difficile ?'],
  ]);
  assert.match(reply('c’est quoi le passage le plus dur ?', calm).text, /passage 5, mesures 31 à 38/);
});
test('quel niveau : celui du morceau, et le sien', () => {
  for (const q of ['c’est quel niveau ce morceau ?', 'est-ce que ce morceau est dur ?', 'quel niveau ?', 'c’est quoi la difficulté de ce morceau ?']) assert.match(reply(q, calm).text, /^Lettre à Élise, Ludwig van Beethoven : niveau intermédiaire\./, q);
  assert.match(reply('c’est quoi mon niveau ?', calm).text, /Je ne te connais pas encore assez/); const c = { ...calm, songs: CATALOG.map((s) => (s.id === 'ex-ode' ? { ...s, pct: 100, got: 4 } : s)), harder: [{ id: 'greensleeves' }] };
  assert.match(reply('quel est mon niveau ?', c).text, /Ode à la joie, niveau débutant/); assert.equal(first('quel morceau est à mon niveau ?', c), 'open greensleeves');
});
test('un compositeur ou un genre : ses morceaux, pas une réponse sur celui qui est ouvert', () => {
  const by = (id) => CATALOG.find((s) => s.id === id).by, title = (id) => CATALOG.find((s) => s.id === id).title;
  for (const q of ['Chopin facile', 'du Chopin facile', 'Chopin c’est trop dur', 'est-ce que Chopin est difficile ?', 'quel niveau pour jouer Chopin ?', 'le plus facile de Chopin']) { const l = got(q, calm).length && reply(q, calm).acts.map((a) => a.arg); assert.equal(l.length, 3, q); for (const id of l) assert.match(by(id), /Chopin/, q); assert.ok(at(l[0]) <= at(l[2]), q); }
  for (const [q, re] of [['un nocturne facile', /Nocturne/], ['un prélude facile', /Prélude/], ['une valse de Chopin en version facile', /Valse/], ['je veux un nocturne de Chopin en version facile', /Nocturne/]]) for (const a of reply(q, calm).acts) assert.match(title(Array.isArray(a.arg) ? a.arg[0] : a.arg), re, q);
  const hard = reply('une sonate difficile', calm).acts.map((a) => a.arg); assert.ok(at(hard[0]) >= at(hard[1]) && at(hard[1]) > 41);
  for (const q of ['je veux jouer du Bach en version facile', 'une valse de Chopin en version facile']) assert.ok(reply(q, calm).acts.every((a) => a.do === 'openAs' && a.arg[1] === 'easy'), q);
  assert.match(reply('est-ce que Chopin est difficile ?', calm).text, /^De Frédéric Chopin, j’en ai \d+, du niveau facile au niveau avancé/); assert.match(reply('Beethoven c’est dur ?', calm).text, /^De Ludwig van Beethoven/); assert.match(reply('le morceau le plus dur de Beethoven', calm).text, /les plus durs/);
  // le piano ou la musique en général
  for (const q of ['est-ce que le piano est difficile ?', 'apprendre le piano c’est dur ?', 'c’est dur la musique classique ?']) assert.match(reply(q, calm).text, /^Le début demande de la patience/, q);
  // le plus dur et le plus facile de tous
  assert.match(reply('un morceau plus dur que la campanella', calm).text, /La Campanella est déjà ce que j’ai de plus dur/); assert.match(reply('un morceau plus facile que l’ode à la joie', calm).text, /Ode à la joie est déjà ce que j’ai de plus facile/);
});
test('des mots qui se ressemblent : durer, allegro, mode, bémol', () => {
  for (const c of [calm, busy]) {
    for (const [q, re] of [['combien dure une blanche ?', /deux temps/], ['une noire dure un temps ?', /un temps/], ['une croche dure combien', /demi-temps/], ['c’est quoi allegro ?', /italiens/], ['que veut dire allegretto ?', /italiens/], ['c’est quoi le mode mineur', /Majeur et mineur/], ['combien de temps dure ce morceau ?', /^Lettre à Élise dure environ 3 minutes/]]) assert.match(reply(q, c).text, re, q);
    assert.ok(got('ça dure trop longtemps', c).includes('way')); assert.deepEqual(got('je veux jouer l’hiver allegro', c), ['open', 'hear']); assert.equal(reply('je veux jouer l’hiver allegro', c).acts[0].arg, 'hiver');
    for (const q of ['les bémols sont durs', 'les noires sont dures']) assert.ok(!reply(q, c).acts.some((a) => a.do === 'open' || a.do === 'openAs' || a.do === 'hear'), q);
  }
  for (const q of ['mode mineur', 'quel est le mode de ce morceau ?']) assert.ok(!reply(q, calm).acts.some((a) => a.do === 'version'), q);
  assert.deepEqual(got('mode facile', calm), ['easy']);
});
test('pourquoi c’est dur : l’endroit, avec ou sans point d’interrogation ; une main demandée passe avant le reste', () => {
  for (const q of ['pourquoi ce morceau est si dur', 'pourquoi ce morceau est si dur ?', 'pourquoi c’est si dur ?', 'pourquoi c’est difficile ici ?']) assert.deepEqual(got(q, { ...ctx, level: 'full' }), ['spot'], q);
  for (const c of [calm, busy]) for (const [q, h] of [['je veux travailler la main gauche, c’est plus simple', 'L'], ['je veux jouer juste la main droite, c’est plus facile', 'R']]) assert.deepEqual(reply(q, c).acts.map((a) => [a.do, a.arg]), [['hand', h]], q);
  assert.deepEqual(got('la main droite est facile, je veux passer à la suite', busy)[0], 'skip');
  // le titre suivi de « facile » : ce morceau, dans sa version facile
  assert.deepEqual(got('lettre à élise facile', calm), ['easy']); assert.deepEqual(got('marche turque facile', calm), ['marche-turque:easy', 'hear']);
});
test('une partition ajoutée, jouée en version facile : son vrai niveau, ou celui de la version ouverte', () => {
  const mine = (more) => ({ ...calm, title: 'Ma chanson', by: '', level: 'easy', songs: [...CATALOG, { id: 'x1', title: 'Ma chanson', d: 18, pct: 0, ...more }] });
  assert.equal(reply('quel niveau ?', mine({ full: 60 })).text, 'Ma chanson : niveau avancé. C’est celui de la version complète : tu joues la version facile.');
  assert.equal(reply('quel niveau ?', mine({})).text, 'Ma chanson, version facile : niveau débutant.');
});
test('qui débute, ou veut apprendre à lire, est envoyé au cours ; un morceau facile reste un morceau', () => {
  const course = { begun: false, next: 'Poser la main', done: 0 }, c = { ...home, course };
  for (const q of ['je débute au piano', 'Je n’ai jamais joué de piano', 'je suis débutant', 'par où commencer ?', 'je veux apprendre le piano', 'tu as des cours ?', 'je veux prendre des leçons', 'je sais pas lire les notes', 'apprendre à lire une partition']) { const r = reply(q, c); assert.equal(r.acts[0]?.do, 'course', q); assert.equal(r.acts[0].label, 'Voir le cours', q); }
  const on = reply('je veux continuer le cours', { ...ctx, course: { begun: true, next: 'Do, Ré, Mi', done: 3 } }); assert.match(on.text, /« Do, Ré, Mi »/); assert.equal(on.acts[0].label, 'Reprendre le cours');
  for (const q of ['un morceau facile pour débuter', 'propose un morceau pour un débutant', 'où j’en suis ?', 'au cours de la mesure 12', 'je bloque en cours de route']) assert.notEqual(reply(q, { ...ctx, course }).acts?.[0]?.do, 'course', q);
});
