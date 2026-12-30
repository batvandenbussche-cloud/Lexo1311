import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LINES, knows, learn, script } from '../js/voice.js';
import { STEPS, VEILS } from '../js/coach.js';
import { PARTS } from '../js/session.js';
import { HABITS } from '../js/profile.js';
import { TEXTS, LESSONS } from '../js/lessons.js';
import { Quiz } from '../js/course.js';

test('la voix : chaque phrase a son enregistrement, chaque consigne est dite', () => {
  for (const [id] of LINES) assert.ok(fs.statSync(new URL(`../assets/voice/${id}.mp3`, import.meta.url)).size > 1000, id);
  assert.equal(new Set(LINES.map((l) => l[0])).size, LINES.length);
  for (const [k, s] of Object.entries(STEPS)) if (s.tip && k !== 'listen') assert.equal(script(s.tip).length, s.tip.split(/(?<=[.!?])\s+/).length, s.tip);
  assert.deepEqual(script('Bravo. Main gauche maintenant.'), ['bravo', 'gauche-m']);
  assert.deepEqual(script('Propre ! On accélère un peu.'), ['propre', 'vite']);
  assert.deepEqual(script('On laisse le passage 2 pour l’instant, on y reviendra. Voici le passage 3.'), ['laisse', 'suivant']);
  assert.deepEqual(script('Passage appris. Tu as fait 41 % du morceau. Encore 2 passages. On continue : Passage 2 : main droite.'), ['appris', 'continue']);
  assert.deepEqual(script('Tu as hésité mesure 3, main gauche, vers le Sol. On ne travaille que ça.'), ['hesite', 'que-ca']);
});

test('la voix dit aussi les parties de la séance, les aides qui s’effacent, les exercices et les conseils', () => {
  const all = (t) => assert.equal(script(t).length, t.split(/(?<=[.!?])\s+/).length, t);
  for (const p of PARTS) all(p.tip);
  for (const v of VEILS) if (v.tip) all(v.tip);
  all('Très bien. Encore une fois, pour que ça reste dans les doigts.'); all('Un passage rejoué.');
  for (const h of Object.values(HABITS)) all(h.how);
  all('La main gauche couvre la mélodie. Joue-la beaucoup plus doucement, comme si elle chuchotait.');
  all('Tu lâches les touches trop tôt, et la mélodie est hachée. Garde chaque doigt enfoncé jusqu’à la note suivante.');
  all('Mesure 5 : la note qui suit le Mi arrive trop tard.');
  all('Mesure 5 : le Mi dure deux fois plus longtemps que le Ré qui suit. Tu les joues presque pareil.');
  all('C’est fini pour aujourd’hui. Un passage appris. Cette nuit, tes doigts retiennent tout seuls.');
  assert.deepEqual(script('Voici le passage 4, un des plus durs. On le commence tôt, pour lui laisser du temps.'), ['dur', 'tot']);
  // la fausse note se lit, elle ne se dit pas : la voix couperait le jeu
  assert.deepEqual(script('Do♯ : ce n’est pas la bonne touche'), []);
});

test('le cours : chaque phrase d’une leçon et chaque remarque a son enregistrement', () => {
  learn(TEXTS);
  for (const t of TEXTS) { assert.ok(knows(t), t); for (const id of script(t)) assert.ok(fs.statSync(new URL(`../assets/voice/${id}.mp3`, import.meta.url)).size > 1000, `${id} ${t}`); }
  // une personne qui se trompe beaucoup : tout ce que l'application lui répond peut être dit
  let k = 7; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  for (const s of LESSONS.flatMap((l) => l.steps).filter((x) => x.k === 'trouve' || x.k === 'lis')) for (let go = 0; go < 6; go++) {
    const q = new Quiz(s, { avoid: [60], rnd });
    for (let i = 0; i < 80 && !q.over; i++) {
      for (const t of [q.ask, i % 9 === 8 ? q.hint() : null]) assert.ok(!t || knows(t), t);
      const l = q.lit(), r = q.note(rnd() < 0.4 && l.length ? l[Math.floor(rnd() * l.length)] : 48 + Math.floor(rnd() * 37), { now: i, sure: true });
      assert.ok(!r.say || knows(r.say), r.say);
    }
  }
  for (const t of ['Oui.', 'C’est ça.', 'Parfait.', 'À toi.', 'À toi. Je t’attends à chaque note.', 'Encore une fois. Je t’attends à chaque note.', 'Leçon finie. Repose-toi un peu, ou continue.']) assert.ok(knows(t), t);
});
