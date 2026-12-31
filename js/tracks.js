// Un fichier MIDI du commerce contient souvent tout un orchestre. Ici on trouve ce qui se joue au piano :
// la partie de piano elle-même, ou la mélodie à droite et la basse à gauche.
const FAMILY = ['Piano', 'Percussion à clavier', 'Orgue', 'Guitare', 'Basse', 'Cordes', 'Ensemble', 'Cuivre', 'Instrument à anche', 'Flûte', 'Synthé soliste', 'Nappe de synthé', 'Effet', 'Instrument du monde', 'Percussion', 'Bruitage'];
export const instrument = (t) => (t.prog >= 0 ? FAMILY[t.prog >> 3] : '');
const RIGHT = /\b(rh|up\w*|upper|right|droite|treble|sol)\b/i, LEFT = /\b(lh|down\w*|lower|left|gauche)\b/i;
const SUNG = /melod|mélod|vocal|voice|voix|chant|sing|lead/i, BACK = /back|choir|chorus|choeur|chœur|oohs|aahs|harmon/i;
const avg = (t) => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length;
const starts = (t) => new Set(t.notes.map((n) => Math.round(n.beat * 8))).size;
const bars = (t) => new Set(t.notes.map((n) => Math.floor(n.beat / 4))).size;

// rend null si le fichier est déjà un morceau de piano ordinaire (une ou deux portées),
// sinon les façons de le jouer : { piano, song }, chacune donnant la main de chaque piste, ou null si elle n'existe pas
export function waysToPlay(raw) {
  const T = raw.tracks, any = T.some((t) => t.prog >= 0), isPiano = (t) => !any || (t.prog ?? 0) < 8;
  if (T.length < 2 || (T.length === 2 && T.every(isPiano))) return null;
  const total = Math.max(...T.map(bars)), P = T.map((t, i) => ({ t, i, n: t.notes.length })).filter((x) => isPiano(x.t)), hands = () => T.map(() => 'none');
  const side = (t) => (RIGHT.test(t.name) ? 'R' : LEFT.test(t.name) ? 'L' : '');
  let piano = null;
  if (P.length === T.length) { // une partition de piano écrite en plusieurs voix : toutes comptent
    piano = hands();
    for (const { t, i } of P) piano[i] = side(t) || (avg(t) >= 60 ? 'R' : 'L');
    return { piano, song: null };
  }
  if (P.length) {
    const [a, b] = [...P].sort((x, y) => y.n - x.n);
    // un piano présent trop peu de temps n'est pas « la partie de piano » du morceau
    if (bars(a.t) >= total * 0.4) {
      piano = hands();
      const two = b && b.n > a.n * 0.2 && bars(b.t) >= total * 0.4 && ((side(a.t) && side(b.t) && side(a.t) !== side(b.t)) || Math.abs(avg(a.t) - avg(b.t)) >= 9);
      if (two) { const up = side(a.t) ? side(a.t) === 'R' : avg(a.t) > avg(b.t); piano[a.i] = up ? 'R' : 'L'; piano[b.i] = up ? 'L' : 'R'; } else piano[a.i] = 'auto';
    }
  }
  // la mélodie : une note à la fois, dans le registre d'une voix, présente pendant une bonne partie du morceau
  const score = (t) => {
    const one = starts(t) / t.notes.length, h = avg(t);
    if (one < 0.75 || h < 52 || h > 88 || bars(t) < total * 0.25) return 0;
    return one + bars(t) / total + (SUNG.test(t.name) ? 2 : 0) - (BACK.test(t.name) ? 1 : 0) + (t.prog >= 80 && t.prog < 88 ? 0.4 : 0) - (t.prog >= 88 && t.prog < 104 ? 0.8 : 0) - Math.max(0, t.notes.length / starts(t) - 1);
  };
  const bassy = (t) => (t.prog >= 32 && t.prog < 40 ? 2 : 0) + (avg(t) < 50 ? 1 : 0) + bars(t) / total, all = T.map((t, i) => ({ t, i }));
  const mel = all.map((x) => ({ ...x, s: score(x.t) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s)[0];
  const low = mel && all.filter((x) => x !== mel && x.i !== mel.i && bassy(x.t) >= 1.3).sort((x, y) => bassy(y.t) - bassy(x.t))[0];
  let song = null;
  if (mel && low) { song = hands(); song[mel.i] = 'R'; song[low.i] = 'L'; }
  return { piano, song };
}

// les boutiques, avec le titre cherché quand leur site le permet
export const shops = (q = '') => {
  const s = encodeURIComponent(q.trim());
  return [
    { name: 'midifiles.com', what: 'En français, plus de 40 000 titres. Choisis « MIDI », pas « MP3 ». Environ 16 € le titre.', url: s ? `https://midifiles.com/fr/songs?q=${s}` : 'https://midifiles.com/fr/songs' },
    { name: 'Geerdes', what: 'En anglais. Souvent moins cher, environ 6 € le titre. Écris le titre dans leur recherche.', url: 'https://geerdes.media/apps/shop' },
    { name: 'MuseScore', what: 'Des arrangements écrits pour le piano. Il faut un abonnement pour la plupart. Les partitions « officielles » ne donnent que le PDF : ajoute-le ici, je le lirai.', url: s ? `https://musescore.com/sheetmusic?text=${s}` : 'https://musescore.com/sheetmusic' },
  ];
};
