// L'oreille du micro : ce qu'elle entend, et ce que l'application en décide.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { Ear } from '../js/ear.js';
import { Listener, Pitch, fromC, pitchText } from '../js/listen.js';

const RATE = 48000, file = fs.readFileSync(new URL('../assets/ear.bin', import.meta.url)), weights = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, noise = () => rnd() * 2 - 1;
// une corde frappée : des harmoniques un peu trop hautes, qui s'éteignent plus vite dans l'aigu, et le choc du marteau
function strike(out, at, midi, vel = 0.5) {
  const f = 440 * 2 ** ((midi - 69) / 12), B = 0.0004;
  for (let h = 1; h < 24 && h * f < 12000; h++) {
    const w = 2 * Math.PI * h * f * Math.sqrt(1 + B * h * h) / RATE, a = vel * 0.3 * Math.exp(-h * (0.42 - vel * 0.25)), d = 1 / (RATE * (2.2 * 2 ** ((60 - midi) / 24) / (1 + h * 0.3))), ph = rnd() * 6.28;
    for (let i = 0; i < RATE * 2 && at + i < out.length; i++) out[at + i] += a * Math.sin(w * i + ph) * Math.exp(-i * d) * Math.min(1, i / 60);
  }
  for (let i = 0, y = 0; i < 1500 && at + i < out.length; i++) { y += (noise() - y) * 0.12; out[at + i] += y * vel * 0.12 * Math.exp(-i / 300); }
}
// fait écouter un son à l'application, comme au micro : par petits paquets
function listen(pcm, expected, after = () => -9) {
  const ear = new Ear(RATE, weights), ls = new Listener(), hits = [], heard = [];
  let n = 0;
  for (let i = 0; i < pcm.length; i += 960) ear.hear(pcm.subarray(i, i + 960), (e) => { const t = ++n * 0.02 + 16384 / RATE - 0.02, r = ls.frame(e.on, e.up, t, expected(t, hits), after(hits)); for (const m of r.hits) hits.push({ m, t, at: r.at }); if (r.heard !== null) heard.push({ m: r.heard, t }); });
  return { hits, heard };
}

test('une note jouée est reconnue vite, une seule fois', () => {
  const pcm = new Float32Array(RATE * 3).map(() => noise() * 0.0004);
  strike(pcm, RATE, 64);
  // la même note reste demandée : elle ne doit pas compter deux fois
  const { hits } = listen(pcm, () => [64], (h) => (h.length ? h[h.length - 1].at : -9));
  assert.equal(hits.length, 1); assert.ok(hits[0].t > 1 && hits[0].t < 1.16, `reconnue à ${hits[0].t}`); assert.ok(Math.abs(hits[0].at - 1) < 0.06);
});
test('une suite de notes, chacune à son tour', () => {
  const tune = [60, 62, 64, 65, 67, 65, 64, 62, 60, 60], pcm = new Float32Array(RATE * 8).map(() => noise() * 0.0004);
  tune.forEach((m, i) => strike(pcm, Math.round(RATE * (0.8 + i * 0.6)), m, 0.3 + 0.05 * i));
  const { hits } = listen(pcm, (t, h) => (h.length < tune.length ? [tune[h.length]] : []), (h) => (h.length ? h[h.length - 1].at : -9));
  assert.deepEqual(hits.map((h) => h.m), tune);
  hits.forEach((h, i) => assert.ok(Math.abs(h.at - (0.8 + i * 0.6)) < 0.08, `note ${i} datée de ${h.at.toFixed(2)}`));
});
test('la note d’à côté, l’octave et le bruit ne comptent pas', () => {
  for (const [played, wanted] of [[62, 64], [63, 64], [65, 64], [52, 64], [76, 64], [57, 64]]) {
    const pcm = new Float32Array(RATE * 2.2).map(() => noise() * 0.0004); strike(pcm, RATE, played);
    assert.deepEqual(listen(pcm, () => [wanted]).hits, [], `${played} pris pour ${wanted}`);
  }
  const wind = new Float32Array(RATE * 3); let y = 0; for (let i = 0; i < wind.length; i++) { y += (noise() - y) * 0.1; wind[i] = y * 0.3 * (0.6 + 0.4 * Math.sin(i / 9000)); }
  const r = listen(wind, () => [60, 64, 67]); assert.deepEqual(r.hits, []); assert.deepEqual(r.heard, []);
});
test('une autre note bien nette est nommée', () => {
  const pcm = new Float32Array(RATE * 2.2).map(() => noise() * 0.0004); strike(pcm, RATE, 67);
  assert.deepEqual(listen(pcm, () => []).heard.map((h) => h.m), [67]);
});

// sans son : ce que l'application décide, à partir de chances écrites à la main
function decide(script, { expected = [60], done = [], after = -9, rules } = {}) {
  const ls = new Listener(rules), out = [];
  for (let i = 0; i < 100; i++) { const t = i * 0.02, on = new Float32Array(88), up = new Float32Array(88); for (const [m, a, p] of script) if (t >= a - 1e-9 && t < a + 0.06) on[m - 21] = p; const r = ls.frame(on, up, t, expected, after, done); out.push({ t, ...r }); }
  return out;
}
test('ce qui résonne n’est pas une deuxième frappe', () => {
  const n = (s, o) => decide(s, o).flatMap((r) => r.hits).length;
  assert.equal(n([[60, 0.5, 0.95]]), 1);
  assert.equal(n([[60, 0.5, 0.95], [60, 0.72, 0.6]]), 1);   // la résonance ondule
  assert.equal(n([[60, 0.5, 0.95], [60, 0.8, 0.97]]), 2);   // une vraie nouvelle frappe
  assert.equal(n([[60, 0.5, 0.3]]), 0);                      // trop incertain
  assert.equal(n([[48, 0.5, 0.95], [60, 0.5, 0.6]]), 0);    // l'harmonique du Do grave
  assert.equal(n([[48, 0.5, 0.95], [60, 0.5, 0.6]], { expected: [48, 60] }), 2); // l'octave demandée
});
test('un accord rejoué en entier passe, même s’il en manque un morceau', () => {
  const o = { expected: [67], done: [60, 64], after: 0.2 };
  assert.ok(!decide([[60, 0.9, 0.95], [64, 0.9, 0.95]], o).some((r) => r.again));                       // un doute sur le Sol : on redemande
  assert.ok(decide([[60, 0.9, 0.95], [64, 0.9, 0.95], [67, 0.92, 0.2]], o).some((r) => r.again));       // le Sol s'entend un peu
  assert.equal(decide([[60, 0.7, 0.95], [60, 1.4, 0.95]], o).filter((r) => r.again).length, 1);        // au troisième essai, on n'insiste pas
});

test('le son du micro est lu sans trou ni doublon, même quand les lectures sont irrégulières', async () => {
  const { MicInput } = await import('../js/inputs.js');
  const all = new Float32Array(RATE * 12).map(() => noise() * 0.1), N = 32768;
  for (const [lag, holes] of [[0, false], [3, false], [0, true]]) {
    let end = 40000 - (40000 % 128), out = [], cuts = 0;
    const mic = Object.assign(new MicInput({ ctx: { sampleRate: RATE } }, () => [], () => {}, () => {}), { buf: new Float32Array(N), tail: null, openAt: 0, hearing: {} });
    mic.an = { getFloatTimeDomainData: (b) => b.set(all.subarray(end - N, end)) };
    const from = end - 16384;
    while (end < all.length - 60000) {
      mic.an.getFloatTimeDomainData(mic.buf);
      const x = mic.fresh(end / RATE + (rnd() - 0.5) * 0.004 * lag);   // l'horloge et le son ne sont jamais parfaitement d'accord
      if (mic.hearing.clear) { cuts++; mic.hearing.clear = false; out = []; }
      out.push(x);
      end += 128 * Math.round(rnd() * (holes && rnd() < 0.02 ? 400 : 20));
    }
    const got = new Float32Array(out.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of out) { got.set(x, o); o += x.length; }
    const start = holes && cuts ? null : from;
    if (start !== null) { assert.equal(cuts, 0); for (let i = 0; i < got.length; i++) if (got[i] !== all[from + i]) assert.fail(`écart à ${i}`); }
    else { const s = o ? all.indexOf(got[0]) : -1; let k = s; while (k >= 0 && all[k + 1] !== got[1]) k = all.indexOf(got[0], k + 1); for (let i = 0; i < got.length; i++) if (got[i] !== all[k + i]) assert.fail(`écart après un trou, à ${i}`); }
  }
});

test('un micro de casque sans fil, trois fois plus lent, suffit encore', async () => {
  const { MicInput } = await import('../js/inputs.js'), pcm = new Float32Array(RATE * 3).map(() => noise() * 0.0004);
  strike(pcm, RATE, 57); strike(pcm, RATE * 2, 72);
  const low = new Float32Array(pcm.length / 3); for (let i = 1; i < low.length; i++) low[i] = (pcm[3 * i - 1] + pcm[3 * i] + pcm[3 * i + 1]) / 3;
  const mic = { zoom: 3, scale: MicInput.prototype.scale }, up = new Float32Array(pcm.length);
  for (let i = 0; i < low.length; i += 128) up.set(mic.scale(low.subarray(i, i + 128)), i * 3);
  assert.deepEqual(listen(up, (t) => [t < 1.6 ? 57 : 72]).hits.map((h) => h.m), [57, 72]);
  // une carte son deux fois trop rapide : une moyenne de deux échantillons
  assert.deepEqual([...MicInput.prototype.scale.call({ zoom: 0.5 }, Float32Array.of(1, 3, 5, 7))], [2, 6]);
});

test('un piano accordé un demi-ton plus bas : on le devine, et tout suit', async () => {
  const say = (list) => { const p = new Pitch(); return list.map(([w, g]) => (g === undefined ? (p.right(), 0) : p.other(w, g))); };
  assert.deepEqual(say([[60, 59], [60, 59], [60, 59], [60, 59]]), [0, 0, -1, 0]);      // trois fois de suite la même voisine
  assert.deepEqual(say([[60, 59], [60, 61], [60, 59], [60, 59]]), [0, 0, 0, 0]);       // on cherche la touche : rien d'anormal
  assert.deepEqual(say([[60, 62], [60, 62], [60, 62]]), [0, 0, 0]);                     // la touche blanche d'à côté : une erreur
  assert.deepEqual(say([[60], [62, 61], [62, 61], [62, 61], [62, 61]]), [0, 0, 0, 0, 0]); // une bonne note est déjà passée
  assert.deepEqual([59, 60, 61, 71, 72, 48, 54].map(fromC), [-1, 0, 1, -1, 0, 0, -6]);
  assert.equal(pitchText(-1), 'un demi-ton plus bas'); assert.equal(pitchText(2), 'un ton plus haut');
  // le micro entend un Si : c'est la touche Do de ce piano
  const { MicInput } = await import('../js/inputs.js'), got = [], other = [];
  const mic = Object.assign(new MicInput({ ctx: { sampleRate: RATE }, time: 1 }, () => [60], (m) => got.push(m), (m) => other.push(m)), { on: true, deafT: -1e9, shift: -1 });
  const play = (key, t) => { for (let i = 0; i < 12; i++) { const on = new Float32Array(88), up = new Float32Array(88); if (i > 1 && i < 6) on[key - 21] = 0.97; mic.frame(on, up, t + i * 0.02); } };
  play(59, 1); play(60, 3);
  assert.deepEqual(got, [60]); assert.deepEqual(other, [61]);
});

test('le micro ne démarre pas : chaque blocage dit quoi faire', async () => {
  const { micTrouble } = await import('../js/inputs.js'), N = ['NoMic', 'NotFoundError', 'NotReadableError', 'NotAllowedError', 'TypeError'];
  assert.equal(new Set(N.map((n) => micTrouble(n).title)).size, N.length);
  assert.match(micTrouble('NotAllowedError', { apple: true }).text, /Réglages/);
  assert.match(micTrouble('NoMic', { apple: true, midiweb: true }).text, /câble/);
  assert.match(micTrouble('NoMic').text, /Chrome/);
});
