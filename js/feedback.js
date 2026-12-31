// « Donner mon avis » : un petit résumé que la personne relit et envoie elle-même. Rien ne part tout seul.
export const APP = '31'; // la même version que la mémoire hors ligne (sw.js)

const HAND = { R: 'main droite', L: 'main gauche', both: 'les deux mains' };
export const SOURCE = { mic: 'au micro', midi: 'avec le câble', touch: 'sur l’écran', self: 'sans écoute' };

// l'appareil, en mots simples : l'iPad se fait passer pour un Mac
export function device(ua = '', touches = 0, midiweb = false) {
  const what = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touches > 1) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'téléphone Android' : 'tablette Android') : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'PC Windows' : /Linux|CrOS/.test(ua) ? 'ordinateur' : 'appareil inconnu';
  const how = midiweb ? 'MIDIWeb' : /EdgA?\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return what + (how ? `, ${how}` : '');
}

// o : { title, level, passage, of, measure, step, hand, source, noise, ear, weak: [{ m, hand }], pct, device }. Tout est facultatif, sauf l'appareil
export function summary(o) {
  const l = [];
  if (o.title) l.push(`Morceau : ${o.title}${{ easy: ', version facile', medium: ', version moyenne' }[o.level] || ''}${o.pct ? `, ${o.pct} % appris` : ''}`);
  const at = [o.passage && `passage ${o.passage} sur ${o.of}`, o.measure && `mesure ${o.measure}`, o.step && `étape « ${o.step} »`, o.hand && HAND[o.hand]].filter(Boolean).join(', ');
  if (at) l.push(`Endroit : ${at}`);
  if (o.weak?.length) l.push(`Ce qui accroche : ${o.weak.slice(0, 3).map((w) => `mesure ${w.m}${w.hand && w.hand !== 'both' ? ` (${HAND[w.hand]})` : ''}`).join(', ')}`);
  if (o.source) l.push(`Je joue : ${SOURCE[o.source]}${o.source === 'mic' && o.noise ? ', pièce bruyante' : ''}${o.source === 'mic' && o.ear ? ` (${o.ear})` : ''}`);
  l.push(`Appareil : ${o.device}, version ${APP}`);
  return l.join('\n');
}
export const message = (text, sum) => `Mon avis sur Lexo Piano\n${text.trim() ? `\n${text.trim()}\n` : ''}\n${sum}`;
