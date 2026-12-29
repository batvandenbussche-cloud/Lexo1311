import test from 'node:test';
import assert from 'node:assert/strict';
import { aloud, pick } from '../js/voice.js';

test('la voix : texte lisible à haute voix, et une voix française naturelle', () => {
  assert.equal(aloud('Vers le Fa♯, à 80 % : Nocturne op. 9 n° 2'), 'Vers le Fa dièse, à 80 pour cent, Nocturne opus 9 numéro 2');
  const v = (name, lang, localService = true) => ({ name, lang, localService });
  assert.equal(pick([v('Samantha', 'en-US'), v('Eddy', 'fr-FR'), v('Thomas', 'fr-FR'), v('Amélie', 'fr-CA')]).name, 'Thomas');
  assert.equal(pick([v('Samantha', 'en-US')]), null); assert.equal(pick([]), null);
});
