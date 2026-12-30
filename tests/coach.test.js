import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong, nameFr } from '../js/song.js';
import { CATALOG } from '../js/catalog.js';
import { piece } from './piece.js';
import { Coach, Drill, VEILS, fluency, fragments, makePassages, pick, stepsOf, weakSpot } from '../js/coach.js';
import { addFingers } from '../js/fingers.js';

const ode = () => buildSong(piece('ex-ode'));
test('les passages couvrent tout le morceau et les répétitions sont repérées', () => {
  const s = ode(), ps = makePassages(s);
  assert.equal(ps[0].a, 0); assert.equal(ps.at(-1).b, s.measures.length - 1);
  ps.forEach((p, i) => i && assert.equal(p.a, ps[i - 1].b + 1));
  // une reprise est reconnue même si elle ne tombe pas sur le début d'un passage
  const e = buildSong(piece('elise')), q = makePassages(e); assert.ok(q.filter((p) => p.same !== null).length >= 6);
  for (const x of q) if (x.same !== null) { const o = q[x.same]; assert.ok(o.same === null && o.a + x.off + x.b - x.a <= o.b); }
});
test('les passages sont de vraies phrases, pas des miettes', () => {
  const all = [];
  for (const { id } of CATALOG) { const s = buildSong(piece(id)), ps = makePassages(s); assert.equal(ps.reduce((t, p) => t + p.b - p.a + 1, 0), s.measures.length); all.push(...ps.filter((p) => p.same === null).map((p) => p.sec)); }
  all.sort((a, b) => a - b); const mid = all[all.length >> 1]; assert.ok(mid > 12 && mid < 20, String(mid)); assert.ok(all[Math.floor(all.length * 0.1)] > 7);
  assert.ok(makePassages(buildSong(piece('carol'))).length <= 5);
});
test('un passage qui ne passe pas est laissé de côté, puis revient après le suivant', () => {
  const c = new Coach(buildSong(piece('carol')), { stats: {} }, 'full'), learn = (p) => c.steps(p).forEach((s) => c.finish(p, s)), a = c.next().p;
  assert.equal(c.putAside(a, 'R'), true); const b = c.next(); assert.notEqual(b.p, a); assert.ok(!b.back);
  learn(b.p); let n = c.next(); assert.equal(n.p, a); assert.ok(n.back); assert.equal(n.step, 'R', 'on reprend où ça coinçait');
  assert.equal(c.putAside(a, 'R'), true); n = c.next(); assert.notEqual(n.p, a); learn(n.p); assert.notEqual(c.next().p, a, 'la deuxième fois, il attend plus longtemps'); learn(c.next().p);
  // plus rien d'autre à apprendre : il ne bloque pas la suite
  n = c.next(); assert.equal(n.p, a); assert.equal(c.putAside(a, 'R'), false); assert.ok(c.isDone(a, 'R'));
  for (let i = 0; i < 20 && !c.next().whole; i++) { const x = c.next(); c.finish(x.p, x.step); } assert.ok(c.next().whole);
});
test('le guide avance étape par étape puis propose le morceau entier', () => {
  const rec = { stats: {} }, c = new Coach(ode(), rec, 'full'), seen = [];
  for (let i = 0; i < 90; i++) { const n = c.next(); if (n.whole) break; seen.push(n.p.i + n.step); c.finish(n.p, n.step); }
  assert.deepEqual(seen.slice(0, 10), ['0R', '0L', '0meet', '0light', '0both', '0tempo', '0alone', '1R', '1L', '1meet']);
  assert.ok(seen.includes('1link')); assert.ok(c.next().whole); assert.equal(c.total(), 1);
  assert.ok(c.next(Date.now() + 5 * 864e5).review);
});
test('les progrès d’un ancien découpage sont mis à l’abri, pas mélangés', () => {
  const old = { 0: { done: { R: 1 }, t: 0, u: 1 } }, rec = { stats: { coach: { full: old } } }, c = new Coach(ode(), rec, 'full');
  assert.equal(c.total(), 0); assert.equal(rec.stats.coach.avant.full, old);
  c.finish(c.passages[0], 'R'); assert.ok(new Coach(ode(), rec, 'full').isDone(c.passages[0], 'R'));
});
test('les fragments couvrent le passage et vont jusqu’à la note suivante', () => {
  const s = buildSong(piece('sonate-clair-3'));
  for (const p of makePassages(s).slice(0, 40)) for (const h of ['R', 'L', 'both']) {
    const { units, plan } = fragments(s, p, h), z = s.measures[p.b];
    assert.equal(units[0][0], s.measures[p.a].beat); assert.ok(Math.abs(units.at(-1)[1] - z.beat - z.len) < 1e-6);
    units.forEach((u, i) => { assert.ok(u[1] > u[0]); if (i) assert.equal(u[0], units[i - 1][1]); });
    assert.ok(plan.length <= 8, `passage ${p.i} : ${plan.length} fragments`);
  }
});
test('une étape ratée est démontée en fragments, puis recollée, sans insister', () => {
  const s = buildSong(piece('sonate-clair-3')), d = new Drill(s, makePassages(s)[0], 'R'), parts = d.parts.length;
  assert.ok(parts >= 2 && parts <= 3);
  assert.equal(d.push(40).do, 'again'); assert.equal(d.push(40).do, 'split');
  assert.equal(d.push(50).do, 'again'); assert.equal(d.push(50).do, 'next', 'deux essais ratés : on avance quand même');
  for (let i = 1; i < parts; i++) assert.ok(['next', 'join'].includes(d.push(80).do));
  assert.equal(d.stage, 'last'); assert.equal(d.push(65).do, 'again'); assert.equal(d.push(90).do, 'dim'); assert.equal(d.veil, 1); assert.equal(d.push(90).do, 'done');
});
test('juste deux fois de suite, la seconde sans les touches allumées ; du premier coup et parfait, une fois suffit', () => {
  const s = buildSong(piece('carol')), p = makePassages(s).find((x) => x.R && x.L), ok = { known: true, pace: 0.8, wait: 0.1 }, slow = { known: false, pace: 0.3, wait: 1 };
  for (const step of ['R', 'L', 'both']) {
    assert.equal(new Drill(s, p, step).push(100, null, ok).do, 'done');
    const d = new Drill(s, p, step); assert.equal(d.push(88, null, ok).do, 'dim'); assert.equal(d.veil, 1); assert.equal(d.push(88, null, ok).do, 'done');
    // sept notes sur dix ne suffisent plus, et des notes cherchées non plus
    const e = new Drill(s, p, step); assert.notEqual(e.push(75, null, ok).do, 'done'); assert.notEqual(e.push(100, null, slow).do, 'done');
    // les touches éteintes, ça ne tient plus : on rallume
    const f = new Drill(s, p, step); f.push(90, null, ok); assert.equal(f.push(60, null, ok).do, 'relight'); assert.equal(f.veil, 0); assert.equal(f.push(90, null, ok).do, 'dim'); assert.equal(f.push(90, null, ok).do, 'done');
    // à l'allure rapide, une fois juste suffit
    assert.equal(new Drill(s, p, step, { way: 2 }).push(88, null, ok).do, 'done');
  }
  const t = new Drill(s, p, 'tempo'); assert.equal(t.push(95).do, 'faster'); assert.equal(t.push(95).do, 'faster'); assert.equal(t.push(90).do, 'done'); assert.ok(t.rate <= 0.6);
  // même quelqu'un qui rate tout est libéré, et vite
  for (const id of ['carol', 'elise', 'sonate-clair-3']) { const g = buildSong(piece(id)); for (const q of makePassages(g).slice(0, 12)) for (const step of ['R', 'meet', 'light', 'both', 'tap', 'tempo', 'alone']) { if (['meet', 'light'].includes(step) && !pick(g, q, step).good) continue; const d = new Drill(g, q, step); let n = 1; while (d.push(30, null).do !== 'done') { n++; assert.ok(n <= 11, `${id} ${q.i} ${step} : ${n}`); } } }
});
test('une main déjà apprise ailleurs n’est pas redemandée', () => {
  let saved = 0; for (const { id } of CATALOG) for (const p of makePassages(buildSong(piece(id)))) { if (p.knowR || p.knowL) saved++; assert.ok(stepsOf(p).length >= 1 && stepsOf(p).length <= 11); assert.ok(stepsOf(p, 2).length <= 6); if (p.knowR) assert.ok(!stepsOf(p).includes('R')); }
  assert.ok(saved > 60, String(saved));
});
test('le tempo monte quand c’est propre et redescend quand ça coince', () => {
  const s = ode(), p = makePassages(s)[0], d = new Drill(s, p, 'tempo');
  assert.equal(d.rate, 0.4); assert.equal(d.push(96).do, 'faster'); assert.equal(d.rate, 0.5); assert.equal(d.push(75).do, 'almost'); assert.equal(d.rate, 0.5); assert.equal(d.push(88).do, 'faster'); assert.equal(d.rate, 0.6); assert.equal(d.push(88).do, 'done');
  // si la personne cherche ses notes, le morceau ralentit à sa vitesse, et trois essais suffisent toujours
  const e = new Drill(s, p, 'tempo'); assert.equal(e.push(90, null, { known: false, pace: 0.5, wait: 1 }).do, 'slower'); assert.equal(e.rate, 0.25);
  const ok = { known: true, pace: 0.9, wait: 0.1 }; assert.equal(e.push(90, null, ok).do, 'faster'); assert.equal(e.push(90, null, ok).do, 'faster'); assert.equal(e.push(90, null, ok).do, 'done');
  const h = new Drill(s, p, 'tempo'); h.push(80, null, { pace: 0.3 }); h.push(80, null, { pace: 0.3 }); const r = h.push(80, null, { pace: 0.3 }); assert.equal(r.do, 'done'); assert.ok(!r.soft);
  const g = new Drill(s, p, 'tempo', { rate: 0.7, review: true }); assert.equal(g.push(90).do, 'faster'); assert.equal(g.push(90).do, 'done');
});
test('les doigtés suivent les gammes habituelles', () => {
  const line = (ms, hand) => { const notes = ms.map((midi, i) => ({ midi, hand, beat: i * 0.5, t: i * 0.25, end: i * 0.25 + 0.2 })); addFingers({ notes }); return notes.map((n) => n.f).join(''); };
  assert.equal(line([60, 62, 64, 65, 67, 69, 71, 72], 'R'), '12312345');
  assert.equal(line([48, 50, 52, 53, 55, 57, 59, 60], 'L'), '54321321');
  const s = addFingers(ode());
  assert.ok(s.notes.every((n) => n.f >= 1 && n.f <= 5));
});
test('aucun passage ne demande trop de fragments, et le métronome bat à une vitesse utile', () => {
  for (const id of ['clair-de-lune-b', 'nocturne-2', 'sonate-clair-3', 'gymnopedie-1', 'prelude-rach']) {
    const s = buildSong(piece(id));
    for (const p of makePassages(s)) assert.ok(fragments(s, p, 'both').plan.length <= 11, `${id} ${p.i}`);
    const m = s.measures[4], bpm = 60 / (s.toSec(m.beat + s.pulse(m)) - m.t);
    assert.ok(bpm > 38 && bpm < 220, `${id} : ${bpm}`);
  }
});

// journal d'un essai : fautes seulement là où `bad` le dit
const played = (s, d, bad) => {
  const list = s.notes.filter((n) => n.beat >= d.range[0] - 0.02 && n.beat < d.range[1] - 0.02 && (d.hand === 'both' || n.hand === d.hand)), log = [];
  for (const n of list) { const l = log.at(-1); if (l && n.beat - l.beat < 0.04) l.notes.push(n); else log.push({ beat: n.beat, notes: [n], wrong: 0, hands: [] }); }
  for (const o of log) { const x = o.notes.find(bad); if (x) { o.wrong = 1; o.hands = [[x.hand, 1]]; } }
  return { log, score: Math.round(100 * log.filter((o) => !o.wrong).length / log.length) };
};
test('le guide trouve l’endroit difficile et la main fautive', () => {
  const s = buildSong(piece('fantaisie-impromptu')), p = makePassages(s).find((x) => x.R && x.L), d = new Drill(s, p, 'both');
  const m = s.measures[p.b], bad = (n) => n.hand === 'L' && n.m === p.b && n.beat - m.beat < 0.7;
  const { log, score } = played(s, d, bad), w = weakSpot(s, log);
  assert.ok(w); assert.equal(w.m, p.b); assert.equal(w.hand, 'L'); assert.equal(w.why, 'notes'); assert.ok(w.b - w.a < 3, `${w.b - w.a} temps`);
  assert.equal(weakSpot(s, played(s, d, () => false).log), null);
  // seul, puis les deux mains, puis tout le passage
  assert.equal(d.push(Math.min(score, 65), w).do, 'spot'); assert.equal(d.hand, 'L');
  assert.equal(d.push(80).do, 'join'); assert.equal(d.hand, 'both'); assert.equal(d.push(90).do, 'wide'); assert.ok(d.range[1] - d.range[0] > w.b - w.a); assert.equal(d.push(90).do, 'back');
  assert.equal(d.task, null); assert.equal(d.push(90).do, 'dim'); assert.equal(d.push(90).do, 'done');
});
test('un endroit qui résiste ne bloque jamais la séance', () => {
  for (const [id, step] of [['sonate-clair-3', 'R'], ['fantaisie-impromptu', 'both'], ['sonate-clair-3', 'tempo'], ['ex-ode', 'both']]) {
    const s = buildSong(piece(id)), p = makePassages(s).find((x) => x.R && x.L), d = new Drill(s, p, step), hard = s.notes.filter((n) => n.m === p.a && d.hands !== (n.hand === 'R' ? 'L' : 'R'))[3];
    let n = 0, r, luck = 0;
    // l'élève rate cet endroit neuf fois sur dix au début, puis de moins en moins
    do { const t = played(s, d, (x) => x === hard && (luck = (luck * 7 + 3) % 10) >= Math.min(8, n / 8)); r = d.push(t.score, weakSpot(s, t.log)); n++; } while (r.do !== 'done' && n < 14);
    assert.equal(r.do, 'done', `${id} ${step} : ${n} essais`);
  }
});
test('une main jouée sans hésiter dispense de l’étape en rythme, les endroits difficiles sont retenus puis oubliés', () => {
  const s = buildSong(piece('sonate-clair-3')), rec = { stats: {} }, c = new Coach(s, rec, 'full'), p = c.passages[0], log = [{ want: 0.1, wait: 0.1 }, { want: 0.1, wait: 0.1 }];
  p.hard = 2; c.finish(p, 'R'); assert.equal(c.learnFrom(p, 'R', { score: 100, tries: 1, hes: 0, log }).skipped, 'Rt'); assert.ok(c.isDone(p, 'Rt'));
  c.finish(p, 'L'); assert.ok(!c.learnFrom(p, 'L', { score: 90, tries: 3, hes: 2, log }).skipped); assert.ok(!c.isDone(p, 'Lt'));
  const spot = { a: 4, b: 5, v: 2, hand: 'L', m: 1 };
  c.remember(p, spot, [0, 8]); c.remember(p, spot, [0, 8]);
  assert.equal(c.weak().length, 1); assert.equal(c.weak()[0].spot.m, 1); assert.equal(JSON.stringify(rec).includes('"w"'), true);
  for (let i = 0; i < 4; i++) c.remember(p, null, [0, 8]);
  assert.equal(c.weak().length, 0);
});
test('les doigtés imprimés sont repris et restent cohérents', () => {
  const s = buildSong(piece('sonate-clair-3')), n = s.notes.filter((x) => x.f0); assert.ok(n.length > 600);
  addFingers(s); assert.ok(n.filter((x) => x.f === x.f0).length / n.length > 0.97);
});
test('chaque note de chaque morceau a une main, un nom et un doigt, dans les trois versions', () => {
  for (const { id } of CATALOG) for (const level of ['full', 'medium', 'easy']) {
    const s = addFingers(buildSong(piece(id), { level }));
    for (const n of s.notes) assert.ok(n.f >= 1 && n.f <= 5 && (n.hand === 'R' || n.hand === 'L') && nameFr(n), `${id} ${level} mesure ${n.m + 1}`);
  }
});

const day = 864e5, evening = new Date(2026, 0, 5, 20).getTime();
test('un passage appris revient le lendemain avec moins d’aide, jusqu’à être su par cœur deux jours différents, puis de plus en plus tard', () => {
  const t0 = evening, rec = { stats: {} }, c = new Coach(ode(), rec, 'full'), p = c.passages[0];
  for (const s of c.steps(p)) c.finish(p, s, t0, true, s === 'alone' ? c.veil(p) : null);
  assert.ok(!c.next(t0).review, 'pas le jour même'); assert.equal(c.get(p).h, 2);
  const gaps = [], veils = []; let t = t0, last = t0;
  for (let d = 1; d < 130 && gaps.length < 7; d++) { t = t0 + d * day; if (c.reviews(t).includes(p)) { assert.equal(c.next(t).step, 'alone'); gaps.push(Math.round((t - last) / day)); veils.push(c.veil(p, t)); last = t; assert.equal(c.heart(p), gaps.length > 3); c.finish(p, 'alone', t, true, c.veil(p, t)); } }
  assert.deepEqual(gaps, [1, 2, 1, 7, 14, 30, 60]); assert.deepEqual(veils, [3, 4, 4, 4, 4, 4, 4]);
  // refait trop tôt : le calendrier ne bouge pas ; aidé le jour venu : on revient le lendemain, avec un peu plus d'aide
  const due = c.due(p); c.finish(p, 'alone', t + day, true, 4); assert.equal(c.due(p), due); c.finish(p, 'tempo', due + 1); assert.equal(c.due(p), due);
  c.finish(p, 'alone', due + day / 2, false, 3); assert.equal(Math.round((c.due(p) - due) / day), 1); assert.ok(!c.heart(p)); assert.equal(c.veil(p, due + day / 2), 3); assert.equal(c.veil(p, c.due(p)), 4);
});
test('qui bloque trop sans aide retrouve la partition, sans jamais recommencer sans fin', () => {
  const c = new Coach(ode(), { stats: {} }, 'full'), p = c.passages[0], s = c.song;
  const d = new Drill(s, p, 'alone', { veil: 4 }); assert.equal(d.veil, 4); assert.equal(d.push(40).do, 'show'); assert.equal(d.veil, 3); assert.equal(d.push(70).do, 'almost'); assert.equal(d.push(90).do, 'done');
  const e = new Drill(s, p, 'alone', { veil: 2 }); e.push(30); e.push(30); const r = e.push(30); assert.equal(r.do, 'done'); assert.ok(r.soft); assert.equal(r.veil, 1);
  for (const x of c.steps(p)) if (x !== 'alone') c.finish(p, x, evening); c.finish(p, 'alone', evening, false, 1);
  assert.ok(c.complete(p), 'le passage reste appris'); assert.equal(c.veil(p, evening + day), 2, 'demain, au même point'); assert.equal(VEILS.length, 5);
});
test('quatre révisions par jour au plus, puis on avance', () => {
  const t0 = evening, c = new Coach(buildSong(piece('elise')), { stats: {} }, 'full'), l = c.toLearn();
  for (const p of l.slice(0, 6)) for (const s of c.steps(p)) c.finish(p, s, t0);
  let n = 0; while (n < 20 && c.next(t0 + day).review) { const p = c.next(t0 + day).p; c.finish(p, 'alone', t0 + day, true, c.veil(p, t0 + day)); n++; }
  assert.equal(n, 4); assert.ok(c.next(t0 + 2 * day).review);
});
test('deux passages nouveaux par jour à l’allure tranquille : la guide propose de s’arrêter, sans jamais l’imposer', () => {
  const c = new Coach(buildSong(piece('elise')), { stats: {} }, 'full'), learn = () => { const { p } = c.next(evening); for (const s of c.steps(p)) c.finish(p, s, evening); };
  learn(); assert.ok(!c.next(evening).enough); learn(); const n = c.next(evening); assert.ok(n.enough); assert.ok(n.p && n.step, 'on peut continuer quand même');
  c.finish(n.p, n.step, evening); assert.ok(!c.next(evening).enough, 'un passage commencé se termine'); assert.ok(!c.enough(evening + day));
  const f = new Coach(buildSong(piece('elise')), { stats: {} }, 'full', 2); for (let i = 0; i < 5; i++) { const { p } = f.next(evening); for (const s of f.steps(p)) f.finish(p, s, evening); } assert.ok(!f.next(evening).enough);
});
test('les passages les plus durs commencent tôt, sans prendre la place du début', () => {
  let some = 0;
  for (const { id } of CATALOG) for (const way of [0, 1]) {
    const c = new Coach(buildSong(piece(id)), { stats: {} }, 'full', way), l = c.toLearn(); assert.deepEqual([...c.plan].sort((a, b) => a.i - b.i), l, id);
    if (c.passages.length < 6) { assert.deepEqual(c.plan, l); continue; }
    const k = way ? 2 : 3; assert.deepEqual(c.plan.slice(0, k), l.slice(0, k)); const hard = l.filter((p) => p.hard === 2 && !l.slice(0, k).includes(p)); if (hard.length) { some++; assert.equal(c.plan[k].hard, 2, id); }
  }
  assert.ok(some > 60, String(some));
});
test('les rendez-vous et l’essentiel : moins de notes, une main entière, et rien d’injouable', () => {
  let meet = 0, light = 0;
  for (const { id } of CATALOG) { const s = buildSong(piece(id)); for (const p of makePassages(s)) {
    if (!p.R || !p.L) continue; const mine = s.notes.filter((n) => n.m >= p.a && n.m <= p.b), a = pick(s, p, 'meet'), b = pick(s, p, 'light');
    for (const n of mine) if (a.ids.has(n.id)) assert.ok(mine.some((x) => x.hand !== n.hand && a.ids.has(x.id) && Math.abs(x.beat - n.beat) < 0.09), 'chaque rendez-vous a ses deux mains');
    if (a.good) { meet++; assert.ok(a.ids.size < mine.length * 0.95); }
    assert.ok(mine.filter((n) => n.hand === b.full).every((n) => b.ids.has(n.id)), 'une main est entière'); assert.ok(b.ids.size <= mine.length);
    if (b.good) { light++; const o = mine.filter((n) => n.hand !== b.full); assert.ok(o.filter((n) => b.ids.has(n.id)).length <= o.length * 0.6); }
    if (p.same === null) { assert.equal(stepsOf(p).includes('meet'), a.good); assert.equal(stepsOf(p).includes('light'), b.good); assert.ok(!stepsOf(p, 2).some((x) => ['meet', 'light', 'tap', 'Rt'].includes(x))); }
  } }
  assert.ok(meet > 400 && light > 500, `${meet} ${light}`);
});
test('le rythme à taper n’est proposé que là où il est délicat', () => {
  const has = (id) => makePassages(buildSong(piece(id))).filter((p) => p.tap).length;
  assert.equal(has('ex-ode'), 0); assert.equal(has('ex-prelude'), 0); assert.ok(has('entertainer') >= 3); assert.ok(has('greensleeves') >= 1); assert.ok(has('clair-de-lune') >= 5);
});
test('mettre à jour l’application, ou changer d’allure, ne fait rien perdre', () => {
  const s = buildSong(piece('elise')), old = { cut: 2, su: 1, 0: { done: { R: 1, L: 1, both: 1, tempo: 1 }, v: { tempo: 0.7 }, t: 2, u: 1000, r: 1, due: 5000 }, 1: { done: { R: 1, L: 1, both: 1, tempo: 1 }, t: 2, u: 1000 } }, l = makePassages(s).filter((p) => p.same === null), third = l[2];
  old[third.i] = { done: { R: 1, L: 1, both: 1 }, t: 0, u: 1000 };
  const c = new Coach(s, { stats: { coach: { full: old } } }, 'full'), [a, b, d] = c.toLearn(); assert.deepEqual([a.i, b.i], [0, 1]);
  for (const way of [2, 1, 0]) {
    c.way = way;
    for (const p of [a, b]) { assert.ok(c.complete(p)); assert.equal(c.progress(p), 1); assert.equal(c.veil(p), 2, 'la prochaine révision se joue avec la partition seule'); assert.ok(!c.heart(p)); }
    assert.ok(c.isDone(d, 'light')); assert.ok(!c.isDone(d, 'tempo')); assert.ok(!c.complete(d));
  }
  assert.equal(c.due(a), 5000); assert.equal(c.next(evening).p, a); assert.equal(c.next(evening).step, 'alone');
});
test('quatre passages appris se jouent d’un trait avant le morceau entier, dans tous les morceaux', () => {
  for (const { id } of CATALOG) {
    const c = new Coach(buildSong(piece(id)), { stats: {} }, 'full'), S = c.sections(), t = Date.now();
    if (c.passages.length < 6) { assert.equal(S.length, 0); continue; }
    assert.equal(S[0].a, 0); assert.equal(S.at(-1).b, c.passages.length - 1); S.forEach((s, i) => { assert.ok(s.b > s.a); if (i) assert.equal(s.a, S[i - 1].b + 1); });
    let k = 0, seen = 0; for (let n; !(n = c.next(t)).whole; k++) { assert.ok(k < 2000, id); if (n.section) { assert.ok(c.minutes(n.p, n.step) >= 1); seen++; c.finishSection(n.section); } else { assert.ok(!n.review); c.finish(n.p, n.step, t); } }
    assert.equal(seen, S.length, id); assert.equal(c.total(), 1);
  }
});
test('en rythme, taper à côté fait baisser la note', async () => {
  const { Engine } = await import('../js/engine.js'), s = ode(), run = (extra) => {
    let now = 0, res; const e = new Engine({ get time() { return now; }, stopAll() {}, click() {}, note() {} }, { end: (r) => { res = r; } });
    e.load(s); e.set({ mode: 'play', hands: 'R', input: 'midi', once: true, range: [0, 16] }); e.play();
    const todo = [...e.mine];
    while (!res && now < 60) { now += 0.01; e.frame(); while (todo.length && todo[0].t <= e.pos) { const n = todo.shift(); e.noteOn(n.midi, 'midi'); for (let i = 0; i < extra; i++) e.noteOn(n.midi + 1, 'midi'); } }
    return res.score;
  };
  assert.equal(run(0), 100); assert.ok(run(1) < 80, String(run(1)));
});

// quelqu'un qui cherche chaque note, un peu moins longtemps à chaque reprise
const seeker = (s, d, wait) => { const { log } = played(s, d, () => false); return log.map((o, i) => ({ ...o, want: i ? s.toSec(o.beat) - s.toSec(log[i - 1].beat) : 0, wait })); };
test('des notes justes mais cherchées une à une ne suffisent pas pour passer au rythme', () => {
  for (const id of ['elise', 'carol', 'nocturne-2', 'ex-ode', 'sonate-clair-3']) {
    const s = buildSong(piece(id)), rec = { stats: {} }, c = new Coach(s, rec, 'full'), p = c.toLearn().find((x) => x.R && x.L); let wait = 1.8, runs = 0;
    for (const step of c.steps(p).filter((x) => ['R', 'L', 'both'].includes(x))) {
      if (step !== 'R') wait = 1.4;
      const d = new Drill(s, p, step); let n = 0, r, log;
      do { log = seeker(s, d, wait); r = d.push(100, null, fluency(log, step === 'both')); wait *= 0.78; n++; } while (r.do !== 'done');
      assert.ok(n >= 3 && n <= 14, `${id} ${step} : ${n}`); assert.ok(!r.soft); runs += n;
      c.finish(p, step); c.learnFrom(p, step, { score: 100, tries: n, hes: 0, log }, false);
    }
    const v = c.rate(p, 'tempo'); assert.ok(v >= 0.25 && v <= 0.6, `${id} : ${v}`); assert.ok(new Drill(s, p, 'tempo', { rate: v }).goal <= v + 0.201);
  }
  // qui les sait déjà ne joue qu'une fois
  const s = buildSong(piece('elise')), d = new Drill(s, makePassages(s)[0], 'R'); assert.equal(d.push(100, null, fluency(seeker(s, d, 0.2))).do, 'done');
});
test('les passages commencés avant sont à consolider, les passages appris restent appris', () => {
  const rec = { stats: { coach: { full: { cut: 2, 0: { done: { R: 1, L: 1, both: 1 }, v: { tempo: 0.7 }, t: 0, u: 1 }, 1: { done: { R: 1, L: 1, both: 1, tempo: 1, link: 1 }, t: 2, u: 1 } } } } };
  const c = new Coach(ode(), rec, 'full'); assert.ok(!c.isDone(c.passages[0], 'both')); assert.ok(c.isDone(c.passages[1], 'tempo'));
  c.finish(c.passages[0], 'R'); assert.ok(new Coach(ode(), rec, 'full').isDone(c.passages[0], 'R'));
});
test('on n’enchaîne jamais plus vite que ce qui a été tenu', () => {
  const c = new Coach(buildSong(piece('elise')), { stats: {} }, 'full'); for (const p of c.toLearn()) { for (const x of c.steps(p)) c.finish(p, x); c.get(p).v = { tempo: 0.55 }; }
  assert.equal(c.pace(0, 3, 0.7), 0.55); assert.equal(c.rate(c.passages[0], 'tempo'), 0.55);
});

test('sans écoute : un passage qui tient revient de moins en moins souvent, et la partition reste à l’écran', () => {
  const s = buildSong(piece('ex-ode')), day = 864e5, t0 = new Date(2026, 4, 4, 18).getTime(), c = new Coach(s, { stats: {} }, 'full', 1); c.cap = () => 2;
  const p = c.toLearn()[0]; for (const x of c.steps(p)) c.finish(p, x, t0, true, x === 'alone' ? c.veil(p) : null);
  let t = t0, last = t0; const gaps = [];
  for (let d = 1; d < 90 && gaps.length < 6; d++) { t = t0 + d * day; if (c.reviews(t).includes(p)) { assert.equal(c.veil(p, t), 2); gaps.push(Math.round((t - last) / day)); last = t; c.finish(p, 'alone', t, true, 2); } }
  assert.deepEqual(gaps, [1, 2, 4, 7, 14, 30]); assert.ok(!c.heart(p), 'jamais dit su par cœur');
  // raté : il revient demain, et l'écart repart du début
  t = c.due(p) + day / 2; c.finish(p, 'alone', t, false, 2); assert.equal(Math.ceil((c.due(p) - t) / day), 1); t = c.due(p) + day / 2; c.finish(p, 'alone', t, true, 2); assert.equal(Math.ceil((c.due(p) - t) / day), 2);
  // de retour au câble, on reprend là où on en était : un cran d'aide en moins
  c.cap = () => 4; assert.equal(c.veil(p, c.due(p)), 3);
});

test('au départ, l’aide de l’écran reste : on apprend en rejouant, rien ne s’éteint', () => {
  const s = buildSong(piece('elise')), day = 864e5, t0 = new Date(2026, 4, 4, 18).getTime(), ok = { known: true, wait: 0.2, pace: 1 };
  for (const way of [0, 1, 2]) {
    const c = new Coach(s, { stats: {} }, 'full', way); c.cap = () => 0; const l = c.toLearn();
    for (const p of l) { assert.ok(!c.steps(p).includes('alone')); assert.deepEqual(c.steps(p), stepsOf(p, way).filter((x) => x !== 'alone')); }
    const p = l[0];
    for (const x of c.steps(p)) {
      const d = new Drill(s, p, x, { way, fades: c.fades, veil: c.veil(p) }); let r, n = 0;
      const seen = []; do { r = d.push(88, null, ok); seen.push(r.do); assert.equal(d.veil, 0); assert.ok(!['dim', 'relight', 'show'].includes(r.do), r.do); } while (r.do !== 'done' && n++ < 9);
      if (way < 2 && ['R', 'L', 'both'].includes(x)) assert.deepEqual(seen, ['firm', 'done'], `${x} : une seconde fois, tout affiché`);
      assert.equal(r.do, 'done'); c.finish(p, x, t0, true, null);
    }
    assert.ok(c.complete(p)); assert.equal(c.progress(p), 1);
    // il revient le lendemain, puis de plus en plus tard, toujours avec tout à l'écran
    const gaps = []; let last = t0; for (let k = 1; k < 90 && gaps.length < 6; k++) { const t = t0 + k * day; if (c.reviews(t).includes(p)) { const n = c.next(t); assert.equal(n.step, 'alone'); assert.equal(c.veil(p, t), 0); const d = new Drill(s, p, 'alone', { way, fades: false, veil: 0 }); assert.equal(d.push(90).do, 'done'); assert.equal(d.veil, 0); gaps.push(Math.round((t - last) / day)); last = t; assert.equal(c.finish(p, 'alone', t, true, 0), true); } }
    assert.deepEqual(gaps, [1, 2, 4, 7, 14, 30]); assert.ok(!c.heart(p) && !c.hearts());
    // raté : il revient demain
    const t = c.due(p) + day / 2, d = new Drill(s, p, 'alone', { way, fades: false, veil: 0 }); let r; for (let i = 0; i < 3; i++) r = d.push(50); assert.ok(r.soft); assert.equal(c.finish(p, 'alone', t, false, r.veil), false); assert.equal(Math.ceil((c.due(p) - t) / day), 1);
  }
});
test('choisir plus tard de jouer sans l’aide, ou y renoncer, ne fait rien perdre', () => {
  const s = buildSong(piece('elise')), day = 864e5, t0 = new Date(2026, 4, 4, 18).getTime(), c = new Coach(s, { stats: {} }, 'full', 1); let most = 0; c.cap = () => most;
  const [p, q] = c.toLearn(); for (const x of c.steps(p)) c.finish(p, x, t0, true, null); const total = c.total();
  most = 4; assert.ok(c.complete(p), 'ce qui est appris le reste'); assert.ok(Math.abs(c.total() - total) < 1e-9); assert.ok(c.veil(p, t0 + day) >= 1); assert.ok(c.steps(q).includes('alone'));
  for (const x of c.steps(q)) c.finish(q, x, t0, true, x === 'alone' ? 2 : null); assert.equal(c.veil(q, t0 + day), 3);
  most = 0; assert.ok(c.complete(q)); assert.equal(c.veil(q, t0 + day), 0); assert.equal(c.finish(q, 'alone', t0 + day, true, 0), true); most = 4; assert.equal(c.veil(q, c.due(q)), 3, 'l’aide reprend là où elle en était');
});

test('un long silence de la partition n’a rien à apprendre ni à réviser', () => {
  const N = (beat, midi, hand) => ({ beat, dur: 0.9, midi, vel: 70, ch: 0, hand }), notes = [];
  for (let b = 0; b < 32; b++) notes.push(N(b, 60 + (b * 5) % 12, 'R')); for (let b = 0; b < 32; b += 2) notes.push(N(b, 48 + (b % 7), 'L'));
  for (let b = 160; b < 192; b++) notes.push(N(b, 62 + (b * 7) % 11, 'R')); for (let b = 160; b < 192; b += 2) notes.push(N(b, 47 + (b % 5), 'L'));
  const raw = { tracks: ['R', 'L'].map((h) => ({ name: h, notes: notes.filter((n) => n.hand === h) })), tempos: [{ beat: 0, spq: 0.5 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [], pedals: [] };
  const s = buildSong(raw, { hands: ['R', 'L'] }), c = new Coach(s, { stats: {} }, 'full'), quiet = c.passages.filter((p) => !p.R && !p.L);
  assert.ok(quiet.length >= 1, 'il y a bien un passage muet'); assert.equal(c.total(), 0); assert.ok(quiet.every((p) => c.complete(p) && !c.toLearn().includes(p)));
  const t0 = new Date(2026, 4, 4, 18).getTime(); let k = 0; for (let n; !(n = c.next(t0)).whole; k++) { assert.ok(k < 200); assert.notEqual(n.step, 'listen'); if (n.section) c.finishSection(n.section); else c.finish(n.p, n.step, t0, true, n.step === 'alone' ? 2 : null); }
  assert.equal(c.total(), 1); for (let d = 1; d < 9; d++) assert.ok(c.reviews(t0 + d * 864e5).every((p) => p.R || p.L)); assert.ok(quiet.every((p) => c.easy(t0 + 3600) !== p));
});

test('rejouer un passage avant son jour n’éloigne pas ses révisions, et le rater le ramène demain', () => {
  const t0 = evening, make = () => { const c = new Coach(ode(), { stats: {} }, 'full'), p = c.passages[0]; for (const s of c.steps(p)) c.finish(p, s, t0, true, s === 'alone' ? c.veil(p) : null); return { c, p }; };
  const gaps = (extra) => { const { c, p } = make(), out = []; let last = t0; for (let d = 1; d < 130; d++) { const t = t0 + d * day; if (c.reviews(t).includes(p)) { out.push(Math.round((t - last) / day)); last = t; assert.equal(c.finish(p, 'alone', t, true, c.veil(p, t)), true); } else if (extra(d)) { const h = c.get(p).h; assert.equal(c.veil(p, t), h, 'avant l’heure : la même aide'); assert.equal(c.finish(p, 'alone', t, true, h), true); } } return out; };
  const calm = gaps(() => false); assert.deepEqual(calm.slice(0, 7), [1, 2, 1, 7, 14, 30, 60]); assert.deepEqual(gaps(() => true), calm, 'rejoué tous les jours : exactement le même calendrier');
  // su par cœur, puis oublié avant l'heure : il revient demain, sans prendre la place d'une révision du jour
  const { c, p } = make(); let t = t0; for (let d = 1; !c.heart(p); d++) { t = t0 + d * day; if (c.reviews(t).includes(p)) c.finish(p, 'alone', t, true, c.veil(p, t)); }
  t += 3 * day; const n = c.rec.stats.review; assert.ok(c.due(p) > t); assert.equal(c.finish(p, 'alone', t, true, 2), false); assert.equal(Math.ceil((c.due(p) - t) / day), 1); assert.equal(c.veil(p, c.due(p)), 3); assert.ok(!c.heart(p)); assert.deepEqual(c.rec.stats.review, n);
});
test('tenu ou pas : l’application et la guide disent la même chose', () => {
  const c = new Coach(ode(), { stats: {} }, 'full'), p = c.passages[0]; for (const s of c.steps(p)) c.finish(p, s, evening, true, s === 'alone' ? 2 : null);
  const t = evening + day, d = new Drill(c.song, p, 'alone', { veil: c.veil(p, t) }); assert.equal(d.push(40).do, 'show'); const r = d.push(95); assert.equal(r.do, 'done'); assert.ok(!r.soft);
  assert.equal(c.finish(p, 'alone', t, true, r.veil), false, 'joué avec plus d’aide que prévu : pas encore tenu'); assert.equal(Math.ceil((c.due(p) - t) / day), 1);
});
