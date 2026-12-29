import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSong } from '../js/song.js';
import { addFingers } from '../js/fingers.js';
import { makePassages } from '../js/coach.js';
import { HABITS, habitName, habits, learn, nextUp, tellHabit } from '../js/profile.js';
import { exercise } from '../js/gym.js';
import { groups } from '../js/prof.js';
import { piece } from './piece.js';

// joue tout un morceau : bad(note, note d'avant de la même main) dit si ça accroche
function run(song, bad, every = 0) {
  const log = [], last = {};
  for (const n of song.notes) {
    let e = log.at(-1); if (!e || n.beat - e.beat > 0.04) { log.push((e = { beat: n.beat, notes: [], wait: 0.2, wrong: 0, slow: false, hands: [] })); if (every && log.length % every === 0) { e.wrong = 1; e.hands = [[n.hand, 1]]; } }
    e.notes.push(n); if (!every && bad(n, last[n.hand])) { e.wrong = 1; e.hands = [[n.hand, 1]]; } last[n.hand] = n;
  }
  return log;
}
test('quelqu’un qui rate les grands sauts de la main gauche : c’est ce qui ressort, et rien d’autre', () => {
  const s = addFingers(buildSong(piece('nocturne-2'))) || buildSong(piece('nocturne-2')); let k = 0;
  const tab = learn({}, s, run(s, (n, p) => (n.hand === 'L' && p && Math.abs(n.midi - p.midi) >= 9 ? k++ % 2 === 0 : k++ % 41 === 0)));
  const h = habits([tab]); assert.ok(h.length >= 1); assert.equal(h[0].kind, 'leap'); assert.equal(h[0].hand, 'L'); assert.ok(!h.some((x) => x.hand === 'R'), JSON.stringify(h));
  assert.match(tellHabit(h[0]), /^Ce qui revient chez toi : les grands sauts à la main gauche\. Tu y bloques une fois sur \w+, contre une fois sur \w+ ailleurs\. /);
});
test('jouer bien partout, ou se tromper partout pareil, ne donne aucune habitude', () => {
  const s = buildSong(piece('elise')); assert.deepEqual(habits([learn({}, s, run(s, () => false))]), []); assert.deepEqual(habits([learn({}, s, run(s, null, 5))]), []);
  assert.deepEqual(habits([]), []); assert.deepEqual(habits([undefined, { all: [10, 9] }]), []);
});
test('les comptes de plusieurs morceaux s’additionnent, et les vieux s’effacent', () => {
  assert.deepEqual(habits([{ all: [40, 4], 'chord:R': [8, 3] }]), []); const h = habits([{ all: [40, 4], 'chord:R': [8, 3] }, { all: [40, 4], 'chord:R': [8, 4] }]); assert.equal(habitName(h[0]), 'les accords à la main droite');
  const s = buildSong(piece('elise')), tab = {}; for (let i = 0; i < 12; i++) learn(tab, s, run(s, () => false)); assert.ok(tab.all[0] <= 300);
});
test('chaque habitude a son exercice : court, jouable, dans l’étendue du piano, avec des doigts', () => {
  const s = buildSong(piece('nocturne-2'));
  for (const kind of Object.keys(HABITS)) for (const hand of ['R', 'L']) for (const spot of [null, { a: 8, b: 12, at: 9, hand, m: 2 }, { a: 20, b: 24, at: 21.5, hand, m: 5 }]) {
    const x = exercise(kind, hand, { song: s, spot }), t = buildSong(x.raw, { hands: x.hands }); addFingers(t);
    assert.ok(t.measures.length >= 5 && t.measures.length <= 10 && t.notes.length <= 60, `${kind} ${t.measures.length}`); assert.ok(new Set(t.notes.map((n) => n.beat)).size <= 34, `${kind} : deux minutes, pas plus`); assert.ok(t.notes.length >= 16); assert.ok(t.notes.every((n) => n.midi >= 21 && n.midi <= 108 && n.f >= 1 && n.f <= 5), `${kind} ${hand}`);
    if (kind !== 'both') assert.ok(t.notes.every((n) => n.hand === hand)); else assert.ok(['R', 'L'].every((h) => t.notes.some((n) => n.hand === h)));
    for (let i = 0; i < t.notes.length; i++) { const c = t.notes.filter((n) => n.hand === t.notes[i].hand && Math.abs(n.beat - t.notes[i].beat) < 0.03).map((n) => n.midi); assert.ok(Math.max(...c) - Math.min(...c) <= 16, `${kind} ${hand}`); }
    assert.ok(makePassages(t).length <= 6); assert.ok(x.title);
  }
  // le vrai saut du morceau est dans l'exercice, à la bonne main
  const g = groups(s, 'L', 0, 60), i = g.findIndex((c, k) => k > 4 && Math.abs(c.lo - g[k - 1].lo) >= 12 && c.beat - g[k - 1].beat < 1.2), x = exercise('leap', 'L', { song: s, spot: { a: g[i].beat - 0.5, b: g[i].beat + 0.5, at: g[i].beat, hand: 'L', m: 1 } });
  const l = x.raw.tracks[1].notes.map((n) => n.midi); assert.ok(l.includes(g[i].lo) && l.includes(g[i - 1].lo)); assert.equal(x.raw.tracks[0].notes.length, 0);
});
test('le passage du pouce se fait bien là où l’exercice le demande', () => {
  for (const hand of ['R', 'L']) { const x = exercise('thumb', hand), t = buildSong(x.raw, { hands: x.hands }); addFingers(t); const f = (m) => t.notes.filter((n) => n.m === m).map((n) => n.f).join(''); assert.equal(f(4), '12312345'); assert.equal(f(5), '54321321'); for (const m of [0, 1]) assert.match(f(m), /31/); }
});
test('le morceau suivant est juste un peu plus dur que ce qu’on sait jouer', () => {
  const l = [{ id: 'a', d: 10, pct: 80 }, { id: 'b', d: 30, pct: 60 }, { id: 'c', d: 32 }, { id: 'd', d: 90 }, { id: 'e', d: 40 }, { id: 'f', d: 5 }, { id: 'g', d: 28 }, { id: 'h', d: 50 }];
  assert.deepEqual(nextUp(l).map((s) => s.id), ['c', 'e', 'h']); assert.deepEqual(nextUp([{ id: 'a', d: 95, pct: 90 }, { id: 'b', d: 50 }]).map((s) => s.id), ['b']); assert.deepEqual(nextUp([{ id: 'c', d: 3 }]), []);
});

test('au bout du clavier, le saut ne demande jamais une touche qui n’existe pas', () => {
  // le morceau saute de la touche la plus grave, ou vers la plus aiguë
  for (const [hand, from, to] of [['L', 21, 45], ['L', 45, 21], ['R', 84, 108], ['R', 108, 84], ['L', 22, 27], ['R', 107, 102]]) {
    const N = (beat, midi) => ({ beat, dur: 0.9, midi, vel: 70, ch: 0 }), mine = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => N(b, b % 2 ? to : from)), other = [0, 4].map((b) => N(b, hand === 'L' ? 72 : 48));
    const s = buildSong({ tracks: [{ name: 'a', notes: hand === 'R' ? mine : other }, { name: 'b', notes: hand === 'R' ? other : mine }], tempos: [{ beat: 0, spq: 0.5 }], timesigs: [{ beat: 0, num: 4, den: 4 }], keysigs: [], pedals: [] }, { hands: ['R', 'L'] });
    const x = exercise('leap', hand, { song: s, spot: { a: 1, b: 2, at: 1, hand } }), notes = x.raw.tracks.flatMap((t) => t.notes);
    assert.ok(notes.length >= 8); assert.ok(notes.every((n) => n.midi >= 21 && n.midi <= 108), `${hand} ${from} ${to} : ${notes.map((n) => n.midi)}`);
  }
});
