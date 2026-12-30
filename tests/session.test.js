import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { Coach } from '../js/coach.js';
import { PARTS, Session } from '../js/session.js';
import { piece } from './piece.js';

const DAY = 864e5, T0 = new Date(2026, 5, 1, 18).getTime(), built = new Map();
const song = (id) => { if (!built.has(id)) built.set(id, buildSong(piece(id))); return built.get(id); };
const make = (id, way = 0) => ({ id, coach: new Coach(song(id), { stats: {} }, 'full', way) });
const know = (c, p, now) => { for (const x of c.steps(p)) c.finish(p, x, now, true, x === 'alone' ? 2 : null); };
// fait la séance jusqu'au bout : chaque chose prend sec secondes ; do_ est appelé pour chacune
function live(s, now, sec, act = () => {}) { const l = []; for (let k = 0; k < 200; k++) { const it = s.next(now); if (!it) return l; l.push(it); s.tick(typeof sec === 'function' ? sec(it) : sec); s.mark(it, act(it) || {}); } throw new Error('sans fin'); }
const doing = (songs, now) => (it) => { const c = songs.find((x) => x.id === it.id)?.coach; if (!it.p || it.kind !== 'step') return; const was = c.complete(it.p); c.finish(it.p, it.step, now, true, it.step === 'alone' ? c.veil(it.p, now) : null); return { learned: !was && c.complete(it.p), held: !!it.review }; };

test('première séance : pas d’échauffement sans rien savoir, dix minutes de nouveau, puis on écoute le morceau', () => {
  const a = make('elise'), s = new Session([a], null, { now: T0 }), l = live(s, T0, 60, doing([a], T0));
  assert.equal(l[0].part, 'new'); assert.equal(l[0].first, true); assert.equal(l[0].p.i, 0); assert.equal(l[1].first, false);
  assert.ok(!l.some((x) => x.part === 'warm')); assert.equal(l.filter((x) => x.part === 'new').length >= 9, true); assert.ok(['play', 'listen'].includes(l[l.length - 1].kind)); assert.equal(l[l.length - 1].part, 'fun');
  assert.ok(s.total >= 600 && s.total <= 960, String(s.total)); assert.equal(s.over, true); assert.equal(s.next(T0), null);
});
test('le lendemain : on commence par l’endroit qui accrochait, puis le nouveau, puis les passages d’hier dans le désordre', () => {
  const a = make('elise'), b = make('menuet-sol'), now = T0 + DAY; const l0 = a.coach.toLearn(), m0 = b.coach.toLearn(); know(a.coach, l0[0], T0); know(a.coach, l0[1], T0); know(b.coach, m0[0], T0); know(b.coach, m0[1], T0);
  a.coach.remember(l0[1], { a: song('elise').measures[l0[1].a].beat, b: song('elise').measures[l0[1].a].beat + 2, at: song('elise').measures[l0[1].a].beat + 1, v: 2, hand: 'R', m: l0[1].a, why: 'notes' }, [0, 1]);
  for (const g of Object.values(a.coach.data)) if (g?.w) for (const x of Object.values(g.w)) x[4] = T0;
  const s = new Session([a, b], null, { now }), plan = s.outline(now); assert.deepEqual(plan.map((x) => x.k), PARTS.map((p) => p.k)); assert.match(plan[0].text, /^La mesure \d+, qui accrochait/); assert.match(plan[2].text, /^4 passages de 2 morceaux, avec moins d’aide$/); assert.match(plan[3].text, /sans rien compter/);
  const l = live(s, now, (it) => (it.part === 'mix' ? 40 : 90), doing([a, b], now)), mix = l.filter((x) => x.part === 'mix');
  assert.equal(l[0].kind, 'spot'); assert.equal(mix.length, 4); assert.ok(mix.every((x) => x.review && x.step === 'alone')); for (let i = 1; i < 4; i++) assert.notEqual(mix[i].id, mix[i - 1].id);
  assert.ok(s.total <= 1100, String(s.total)); assert.match(s.summary(), /4 passages rejoués sans aide\./);
});
test('le programme annoncé ne consomme rien', () => {
  const a = make('elise'); know(a.coach, a.coach.toLearn()[0], T0); const s = new Session([a], { kind: 'leap', hand: 'L', rate: 0.4, usual: 0.1, seen: 40 }, { now: T0 + DAY }), before = JSON.stringify(s.save());
  const p = s.outline(T0 + DAY); assert.equal(p[0].text, 'Un petit exercice : les grands sauts à la main gauche'); s.outline(T0 + DAY); assert.equal(JSON.stringify(s.save()), before); assert.equal(s.next(T0 + DAY).kind, 'gym');
});
test('assez de nouveau : la séance passe au mélange, et n’ajoute pas un troisième passage', () => {
  const a = make('elise'), s = new Session([a], null, { now: T0 }), l = live(s, T0, 5, doing([a], T0)); assert.equal(l.filter((x) => x.part === 'new' && x.kind === 'step').reduce((q, x) => q.add(x.p.i), new Set()).size, 2); assert.equal(s.full, true); assert.match(s.summary(), /^2 passages appris\./);
});
test('la fatigue : tout allait bien, trois essais ratés, on finit par le plaisir', () => {
  const a = make('elise'), s = new Session([a], null, { now: T0 }); s.next(T0); s.tick(400); for (const v of [70, 90]) s.score(v, 'a'); assert.equal(s.weary, false); for (const v of [40, 50, 30]) s.score(v, 'a'); assert.equal(s.weary, true);
  const it = s.next(T0); assert.equal(it.part, 'fun'); assert.equal(s.tired, true); s.mark(it); assert.equal(s.next(T0), null);
  const b = new Session([a], null, { now: T0 }); b.next(T0); b.tick(400); b.score(95, 'a'); for (const v of [40, 50, 45, 40, 50, 30]) b.score(v, 'b'); assert.equal(b.weary, false, 'une nouvelle étape difficile n’est pas de la fatigue');
});
test('une étape interminable s’arrête, et la séance se reprend plus tard dans la journée', () => {
  const a = make('sonate-clair-3'), s = new Session([a], null, { now: T0 }); s.next(T0); s.tick(600); assert.equal(s.late, false); s.tick(400); assert.equal(s.late, true);
  const c = make('elise'); know(c.coach, c.coach.toLearn()[0], T0 - DAY); const q = new Session([c], null, { now: T0 }), first = q.next(T0); q.tick(125); q.mark(first); const it = q.next(T0); assert.equal(it.part, 'new'); q.tick(100);
  const back = new Session([c], null, { now: T0, saved: JSON.parse(JSON.stringify(q.save())) }); assert.equal(back.part.k, 'new'); assert.ok(Math.abs(back.total - 225) < 2); const n = back.next(T0); assert.equal(n.part, 'new'); assert.equal(n.first, true);
});
test('un morceau fini se joue en entier, une fois ; un passage tout neuf ne commence pas à la dernière minute', () => {
  const a = make('ex-ode'); for (const p of a.coach.toLearn()) know(a.coach, p, T0 - 40 * DAY); for (const x of a.coach.sections()) a.coach.finishSection(x); const l = live(new Session([a], null, { now: T0 }), T0, 100, doing([a], T0)); assert.equal(l.filter((x) => x.kind === 'whole').length, 1);
  const b = make('elise'), s = new Session([b], null, { now: T0 }); know(b.coach, b.coach.toLearn()[0], T0); s.k = 1; s.mark({ part: 'new', kind: 'step', id: 'elise', p: b.coach.toLearn()[0], step: 'alone' }); s.t[1] = s.limit[1] - 60; assert.notEqual(s.next(T0)?.part, 'new');
});
test('en Tranquille, un débutant avance chaque jour sans que les séances débordent', () => {
  const a = make('menuet-sol'), max = []; let day = 0;
  for (; day < 60 && a.coach.total() < 0.999; day++) { const now = T0 + day * DAY, s = new Session([a], null, { now }); live(s, now, 75, doing([a], now)); max.push(s.total); }
  assert.ok(a.coach.total() > 0.999, String(a.coach.total())); assert.ok(day >= 4 && day <= 25, String(day)); assert.ok(max.every((x) => x <= 1200), max.join(' '));
});

test('quand l’aide de l’écran reste, une révision est un passage qu’on rejoue', () => {
  const a = make('elise'), now = T0 + DAY; a.coach.cap = () => 0; const l = a.coach.toLearn(); know(a.coach, l[0], T0); know(a.coach, l[1], T0);
  const s = new Session([a], null, { now }); assert.match(s.outline(now).find((x) => x.k === 'mix').text, /^2 passages à rejouer$/);
  const all = live(s, now, (it) => (it.part === 'mix' ? 40 : 90), doing([a], now)); assert.equal(all.filter((x) => x.part === 'mix').length, 2); assert.match(s.summary(), /2 passages rejoués\./); assert.ok(!/aide/.test(s.summary()));
});
test('le bilan dit ce qui tient et ce qui reviendra vraiment demain, sans jamais « 0 sur 1 »', () => {
  // [tenu, tiré au sort, reviendra demain]
  const p = { i: 0 }, say = (...l) => { const x = new Session([make('elise')], null, { now: T0 }); for (const [held, extra, back] of l) x.mark({ part: 'mix', kind: 'step', id: 'elise', p, step: 'alone', ...(extra ? { again: true } : { review: true }) }, { held, back }); return x.summary(); };
  assert.equal(say([true]), 'Un passage rejoué sans aide.'); assert.equal(say([true, true]), 'Un passage rejoué sans aide.', 'tiré au sort : il compte aussi'); assert.equal(say([false]), 'Un passage reviendra demain.'); assert.equal(say([false], [false]), '2 passages reviendront demain.');
  assert.equal(say([true], [false]), '1 passage sur 2 rejoué sans aide. L’autre reviendra demain.'); assert.equal(say([true], [true], [false], [false]), '2 passages sur 4 rejoués sans aide. Les autres reviendront demain.'); assert.equal(say(), 'Tu as joué, c’est ce qui compte.');
  assert.equal(say([false, true, true]), 'Un passage reviendra demain.'); assert.equal(say([false, true, false]), 'Tu as joué, c’est ce qui compte.', 'passé avant son jour : son calendrier n’a pas bougé'); assert.equal(say([true], [false, true]), 'Un passage rejoué sans aide.');
});
