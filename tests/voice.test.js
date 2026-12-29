import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LINES, script } from '../js/voice.js';
import { STEPS } from '../js/coach.js';

test('la voix : chaque phrase a son enregistrement, chaque consigne est dite', () => {
  for (const [id] of LINES) assert.ok(fs.statSync(new URL(`../assets/voice/${id}.mp3`, import.meta.url)).size > 1000, id);
  assert.equal(new Set(LINES.map((l) => l[0])).size, LINES.length);
  for (const [k, s] of Object.entries(STEPS)) if (s.tip && k !== 'listen') assert.equal(script(s.tip).length, s.tip.split(/(?<=[.!?])\s+/).length, s.tip);
  assert.deepEqual(script('Bravo. Main gauche maintenant.'), ['bravo', 'gauche-m']);
  assert.deepEqual(script('Propre ! On passe à 134. Tu joues un peu en retard.'), ['propre', 'vite', 'retard']);
  assert.deepEqual(script('On laisse le passage 2 pour l’instant, on y reviendra. Voici le passage 3.'), ['laisse', 'suivant']);
  assert.deepEqual(script('Passage appris. Tu as fait 41 % du morceau. Encore 2 passages. On continue : Passage 2 : main droite.'), ['appris', 'continue']);
  assert.deepEqual(script('Tu as hésité mesure 3, main gauche, vers le Sol. On ne travaille que ça.'), ['hesite', 'que-ca']);
});
