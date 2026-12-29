import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP, device, message, summary } from '../js/feedback.js';

test('la version annoncée est celle de la mémoire hors ligne', () => {
  assert.match(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), new RegExp(`'lexo-${APP}'`));
});
test('l’appareil se dit en mots simples', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  assert.equal(device(mac, 5), 'iPad, Safari');
  assert.equal(device(mac, 5, true), 'iPad, MIDIWeb');
  assert.equal(device(mac, 0), 'Mac, Safari');
  assert.equal(device('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 5), 'téléphone Android, Chrome');
});
test('le résumé dit où l’on en est, et rien de plus', () => {
  const s = summary({ title: 'La lettre à Élise', level: 'easy', pct: 12, passage: 3, of: 20, measure: 14, step: 'Main gauche', hand: 'L', weak: [{ m: 14, hand: 'L' }, { m: 9, hand: 'both' }], source: 'mic', noise: true, device: 'iPad, Safari' });
  assert.equal(s, `Morceau : La lettre à Élise, version facile, 12 % appris\nEndroit : passage 3 sur 20, mesure 14, étape « Main gauche », main gauche\nCe qui accroche : mesure 14 (main gauche), mesure 9\nJe joue : au micro, pièce bruyante\nAppareil : iPad, Safari, version ${APP}`);
  assert.equal(summary({ device: 'Mac' }), `Appareil : Mac, version ${APP}`);
  assert.equal(message('  Super  ', 'x'), 'Mon avis sur Lexo Piano\n\nSuper\n\nx');
});
