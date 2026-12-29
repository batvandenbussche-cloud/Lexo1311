import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { Coach } from '../js/coach.js';
import { absorb } from '../js/merge.js';
import { piece } from './piece.js';

const copy = (x) => JSON.parse(JSON.stringify(x)), song = buildSong(piece('elise')), day = 864e5, T0 = new Date(2026, 5, 1, 18).getTime();
const flat = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const learn = (rec, i, t, upto = Infinity) => { const c = new Coach(song, rec, 'full'), p = c.toLearn()[i]; c.steps(p).slice(0, upto).forEach((s) => c.finish(p, s, t, true, s === 'alone' ? 2 : null)); rec.u = t; return c; };
const state = (rec) => { const c = new Coach(song, rec, 'full'); return c.toLearn().map((p) => c.steps(p).filter((s) => c.isDone(p, s)).length); };

test('deux appareils : ce qui est appris sur l’un et sur l’autre se réunit', () => {
  const start = { id: 'elise', title: 'Lettre à Élise', stats: {}, opt: {} }; learn(start, 0, T0);
  const tablet = copy(start), phone = copy(start); learn(tablet, 1, T0 + day); learn(phone, 2, T0 + 2 * day);
  assert.equal(absorb(tablet, copy(phone)), true); const c = new Coach(song, tablet, 'full'); for (const k of [0, 1, 2]) assert.ok(c.complete(c.toLearn()[k]), `passage ${k + 1}`);
  assert.equal(tablet.u, phone.u); assert.equal(tablet.pct, undefined, 'à recalculer');
  assert.equal(absorb(phone, copy(tablet)), true); assert.equal(flat(phone.stats.coach.full[1]), flat(tablet.stats.coach.full[1]));
  assert.equal(absorb(tablet, copy(phone)), false); assert.equal(absorb(phone, copy(tablet)), false, 'plus rien à échanger');
});
test('un passage appris d’un côté ne redevient pas à apprendre parce qu’on l’a rouvert de l’autre', () => {
  const a = { id: 'elise', stats: {}, opt: {} }, b = copy(a); learn(a, 0, T0); const due = a.stats.coach.full[0].due; learn(b, 0, T0 + 5 * day, 1);
  for (const [x, y] of [[a, b], [b, a]]) { const m = copy(x); absorb(m, copy(y)); const c = new Coach(song, m, 'full'), p = c.toLearn()[0]; assert.ok(c.complete(p)); assert.equal(c.due(p), due); assert.equal(c.get(p).h, 2); }
  // les deux l'ont appris : le calendrier le plus récent l'emporte
  const c = copy(a), k = new Coach(song, c, 'full'), p = k.toLearn()[0]; k.finish(p, 'alone', T0 + day, true, k.veil(p, T0 + day)); c.u = T0 + day; const m = copy(a); absorb(m, copy(c)); assert.equal(m.stats.coach.full[0].h, 3); assert.equal(m.stats.coach.full[0].due, k.due(p)); const n = copy(c); absorb(n, copy(a)); assert.equal(flat(n.stats.coach), flat(c.stats.coach));
});
test('les réglages viennent de la fiche la plus récente, un endroit réglé ne revient pas', () => {
  const a = { id: 'x', title: 'Vieux', opt: { level: 'easy' }, u: 10, stats: { hab: { all: [1, 1] }, coach: { easy: { cut: 2, su: 2, 0: { done: { R: 1 }, t: 0, u: 10, w: { 3: [2, 'R', 1, 0, 1] } } } } } };
  const b = { id: 'x', title: 'Neuf', opt: { level: 'full' }, u: 20, stats: { hab: { all: [9, 2] }, coach: { easy: { cut: 2, su: 2, 0: { done: { L: 1 }, t: 0, u: 20, wu: 20 } }, full: { cut: 2, su: 2 } } } };
  for (const [x, y] of [[a, b], [b, a]]) { const m = copy(x); absorb(m, copy(y)); assert.equal(m.title, 'Neuf'); assert.equal(m.opt.level, 'full'); assert.deepEqual(m.stats.hab.all, [9, 2]); assert.deepEqual(m.stats.coach.easy[0].done, { R: 1, L: 1 }); assert.equal(m.stats.coach.easy[0].w, undefined); assert.ok(m.stats.coach.full); }
  // un ancien découpage ne se mélange pas au nouveau
  const old = { id: 'x', u: 30, stats: { coach: { easy: { cut: 1, 0: { done: { R: 1, L: 1, both: 1 }, u: 30 } } } } }, m = copy(b); absorb(m, copy(old)); assert.deepEqual(m.stats.coach.easy[0].done, { L: 1 }); const o = copy(old); absorb(o, copy(b)); assert.equal(o.stats.coach.easy.cut, 2); assert.deepEqual(o.stats.coach.easy[0].done, { L: 1 });
});
test('un endroit difficile noté sur un appareil est connu de l’autre, et celui qu’on a réglé n’y reste pas', () => {
  const c0 = new Coach(song, { stats: {} }, 'full'), p0 = c0.toLearn()[0], me = song.measures[p0.a], spot = { a: me.beat, b: me.beat + 1, at: me.beat, hand: 'R', m: p0.a, v: 2, why: 'slow', wait: 2 }, range = [0, 99], real = Date.now;
  try {
    Date.now = () => T0; const a = { id: 'elise', stats: {}, opt: {} }; learn(a, 0, T0); const b = copy(a), weak = (r) => new Coach(song, r, 'full').weak().length;
    // le passage n'a pas changé d'étape : seul l'endroit est nouveau
    Date.now = () => T0 + day; const cb = new Coach(song, b, 'full'); cb.remember(cb.toLearn()[0], spot, range); b.u = T0 + day; assert.equal(weak(b), 1);
    assert.equal(absorb(a, copy(b)), true); assert.equal(weak(a), 1, 'il est passé'); assert.equal(absorb(b, copy(a)), false);
    // l'autre avance ailleurs, plus tard, sans rien en savoir : l'endroit reste
    const far = { id: 'elise', stats: {}, opt: {} }; learn(far, 0, T0 + 2 * day); absorb(far, copy(b)); assert.equal(weak(far), 1);
    Date.now = () => T0 + 3 * day; const ca = new Coach(song, a, 'full'); for (let k = 0; k < 6; k++) ca.remember(ca.toLearn()[0], null, range); a.u = T0 + 3 * day; assert.equal(weak(a), 0, 'réglé');
    for (const [x, y] of [[a, b], [b, a]]) { const m = copy(x); absorb(m, copy(y)); assert.equal(weak(m), 0); }
  } finally { Date.now = real; }
});
const past = (done, su = 1, i = 0) => { const p = new Coach(song, { stats: {} }, 'full').toLearn()[i]; return { id: 'elise', u: T0, opt: {}, stats: { coach: { full: { cut: 2, ...(su ? { su } : {}), [p.i]: { done, t: 3, u: T0 } } } } }; }, ALL = { R: 1, L: 1, both: 1, tempo: 1, link: 1 };
test('ce qui était appris avec une ancienne version de l’application le reste, une fois réuni avec le nouveau', () => {
  const p0 = new Coach(song, { stats: {} }, 'full').toLearn()[0];
  for (const [su, done, kept] of [[1, ALL, true], [0, ALL, true], [0, { R: 1, L: 1, both: 1 }, false], [1, { R: 1 }, false]]) {
    const old = past(done, su), alone = copy(old); assert.equal(new Coach(song, alone, 'full').complete(p0), kept, `seul ${su}`);
    const now = { id: 'elise', stats: {}, opt: {} }; learn(now, 1, T0 + day);
    for (const [x, y] of [[now, old], [old, now]]) {
      const m = copy(x); absorb(m, copy(y)); const c = new Coach(song, m, 'full'); assert.equal(c.complete(c.toLearn()[0]), kept, `réuni ${su}`); assert.ok(c.complete(c.toLearn()[1]));
      // l'ancien état revient, encore et encore : plus rien ne bouge
      const was = flat(new Coach(song, m, 'full').data); for (const z of [old, now]) { absorb(m, copy(z)); assert.equal(flat(new Coach(song, m, 'full').data), was); }
    }
  }
});
test('un passage en cours avant la mise à jour ne passe pas pour appris sans avoir été joué sans aide', () => {
  // la fiche de l'appareil et celle de l'espace privé viennent de la même ancienne version
  const mine = past({ R: 1 }), cloud = copy(mine), c = new Coach(song, mine, 'full'), p = c.toLearn()[0]; absorb(mine, copy(cloud));
  for (const s of c.steps(p)) if (s !== 'alone') c.finish(p, s, T0 + day); assert.ok(!c.complete(p)); mine.u = T0 + day; absorb(mine, copy(cloud));
  const again = new Coach(song, copy(mine), 'full'); assert.ok(!again.complete(again.toLearn()[0]), 'il reste à jouer sans aide'); assert.equal(again.stepFor(again.toLearn()[0]), 'alone');
  c.finish(p, 'alone', T0 + day, true, 2); assert.ok(new Coach(song, mine, 'full').complete(p));
  // un endroit réglé depuis ne revient pas avec l'ancien état
  const spot = past(ALL); spot.stats.coach.full[p.i].w = { 0: [2, 'R', 1, 0, T0] }; const m = copy(spot), k = new Coach(song, m, 'full'); absorb(m, copy(spot)); assert.equal(k.weak().length, 1);
  for (let n = 0; n < 6; n++) k.remember(p, null, [0, 99]); absorb(m, copy(spot)); k.recall(); assert.equal(k.weak().length, 0); assert.equal(new Coach(song, copy(m), 'full').weak().length, 0);
});
test('la pochette : le dernier choix l’emporte, et une photo trop lourde pour l’espace privé ne se perd pas', () => {
  const a = { id: 's1', u: 10, cover: 'IMG', opt: {}, stats: {}, pct: 40 }, off = { ...copy(a), u: 20, cover: null, coverAt: 20 }, big = { id: 's1', u: 20, opt: {}, stats: {}, pct: 0 };
  const x = copy(a); absorb(x, copy(off)); assert.equal(x.cover, null); const y = copy(off); absorb(y, copy(a)); assert.equal(y.cover, null);
  const z = copy(a); absorb(z, copy(big)); assert.equal(z.cover, 'IMG'); assert.equal(z.u, 20);
  // retirée, puis une photo choisie ici : l'autre appareil n'en a jamais rien su, et sa fiche plus récente ne l'efface pas
  const photo = { ...copy(off), u: 30, cover: 'PHOTO', coverAt: 30 }, other = { ...copy(off), u: 40 }; absorb(photo, copy(other)); assert.equal(photo.cover, 'PHOTO'); assert.equal(photo.u, 40);
  const late = { ...copy(off), u: 50, cover: null, coverAt: 50 }; absorb(photo, copy(late)); assert.equal(photo.cover, null, 'retirée après : elle part');
});
test('le pourcentage : gardé tant que rien ne change, recalculé dès qu’un progrès arrive ou que la version change', () => {
  const a = { id: 'elise', stats: {}, opt: {} }; learn(a, 0, T0); a.pct = 12; const same = { ...copy(a), u: T0 + 1, pct: 99 }, more = copy(a); learn(more, 1, T0 + day);
  const x = copy(a); absorb(x, copy(same)); assert.equal(x.pct, 12); absorb(x, copy(more)); assert.equal(x.pct, undefined); const y = copy(a); absorb(y, { ...copy(same), opt: { level: 'easy' } }); assert.equal(y.pct, undefined);
});
test('au hasard : trois appareils finissent toujours avec les mêmes progrès, et aucune étape ne se perd', () => {
  let x = 7; const r = (n) => { x = (x * 48271) % 2147483647; return x % n; };
  for (let k = 0; k < 40; k++) {
    let t = T0; const all = [0, 1, 2].map(() => ({ id: 'elise', stats: {}, opt: {}, u: 0 }));
    for (let j = 0; j < 14; j++) { t += 36e5 * (1 + r(30)); const d = all[r(3)]; if (r(4)) learn(d, r(4), t, 1 + r(12)); else { const e = all[r(3)]; if (e !== d) absorb(d, copy(e)); } }
    const before = all.map(state), best = before[0].map((_, i) => Math.max(...before.map((b) => b[i])));
    for (let turn = 0; turn < 2; turn++) for (const a of all) for (const b of all) if (a !== b) absorb(a, copy(b));
    for (const d of all) { assert.equal(flat(d.stats), flat(all[0].stats)); state(d).forEach((v, i) => assert.ok(v >= best[i])); for (const e of all) if (e !== d) assert.equal(absorb(d, copy(e)), false); }
  }
});
test('par l’espace privé : chacun reçoit les progrès de l’autre, une fiche ouverte reste la même, et les échanges s’arrêtent', async () => {
  const cloud = new Map(), ears = []; let writes = 0;
  const snap = () => ({ metadata: { fromCache: false }, docs: [...cloud].map(([id, d]) => ({ id, data: () => copy(d) })) }), tell = () => ears.forEach((cb) => cb(snap()));
  globalThis.window = { claude: { use: async (k) => (k === 'user' ? { id: async () => 'moi' } : { collection: () => ({ doc: (id) => ({ set: async (d) => { writes++; cloud.set(id, copy(d)); tell(); } }), onSnapshot: (cb) => { ears.push(cb); cb(snap()); } }) }) } };
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), one = await import('../js/store.js?un'), two = await import('../js/store.js?deux'), seen = [0, 0];
  // chacun a joué hors ligne avant de se retrouver
  const a = { id: 'elise', stats: {}, opt: {} }, b = copy(a); learn(a, 0, T0); await one.put(a, { quiet: true }); learn(b, 1, T0 + day); await two.put(b, { quiet: true });
  await one.connect(() => { seen[0]++; }); await wait(900); await two.connect(() => { seen[1]++; }); await wait(1900);
  assert.equal(one.get('elise'), a, 'la même fiche, complétée sur place'); assert.equal(two.get('elise'), b); assert.deepEqual(state(a), state(b)); for (const k of [0, 1]) assert.ok(new Coach(song, a, 'full').complete(new Coach(song, a, 'full').toLearn()[k]));
  assert.ok(seen[0] && seen[1]); const n = writes; assert.ok(n <= 4, String(n));
  // pendant que l'un joue, l'autre avance : personne n'efface personne
  learn(a, 2, T0 + 3 * day); await one.put(a); learn(b, 3, T0 + 3 * day + 5); await two.put(b); await wait(2700);
  assert.deepEqual(state(a), state(b)); assert.equal(state(a).filter((v) => v).length, 4); const m = writes; await wait(1000); assert.equal(writes, m, 'plus rien ne circule'); assert.ok(m - n <= 5, String(m - n));
  // une photo trop lourde reste ici, sans qu'on la renvoie sans fin ; et les progrès continuent de passer
  a.cover = 'x'.repeat(240000); a.coverAt = Date.now(); await one.put(a); await wait(1800); assert.equal(cloud.get('elise').cover, undefined); assert.equal(a.cover.length, 240000); const w = writes; await wait(1200); assert.equal(writes, w, 'plus rien ne circule');
  learn(b, 5, T0 + 4 * day); await two.put(b); await wait(1800); assert.deepEqual(state(a), state(b)); assert.equal(a.cover.length, 240000);
  // un appareil resté à l'ancienne version renvoie son ancienne fiche : elle se complète, et les échanges s'arrêtent encore
  const old = past(ALL, 1, 6); old.u = Date.now() + 5000; cloud.set('elise', copy(old)); tell(); await wait(2600); assert.deepEqual(state(a), state(b)); assert.ok(state(a)[6] > 0 && state(a)[5] > 0); assert.equal(cloud.get('elise').stats.coach.full.su, 2); const v = writes; await wait(1200); assert.equal(writes, v, 'plus rien ne circule');
  // supprimé d'un côté : supprimé partout
  await one.del('elise'); await wait(900); assert.equal(two.all().length, 0); delete globalThis.window;
});
