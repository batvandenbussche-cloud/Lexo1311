// Lire une phrase écrite vite, et retrouver le morceau dont elle parle.
export const plain = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/♯/g, ' diese').replace(/♭/g, ' bemol').replace(/[^a-z0-9]+/g, ' ').trim();

// autres noms sous lesquels on demande un morceau
const ALSO = {
  elise: 'fur elise beethoven', korobeiniki: 'tetris', carol: 'cloches noel', 'clair-de-lune-b': 'moonlight moonline sonata', 'sonate-clair-3': 'moonlight moonline sonata 3 troisieme', 'sonate-clair-2': 'moonlight 2 deuxieme', 'marche-turque': 'turkish march rondo alla turca', hiver: 'winter quatre saisons vivaldi', 'hiver-largo': 'winter quatre saisons',
  'vive-le-vent': 'jingle bells noel', anniversaire: 'happy birthday', 'ex-ode': 'ode to joy hymne joie', danube: 'blue danube valse', 'roi-montagne': 'hall of the mountain king peer gynt', reverie: 'traumerei', 'etude-noires': 'black keys', cinquieme: 'symphonie 5 fifth', 'etude-revolution': 'revolutionary', 'goutte-eau': 'raindrop', 'nocturne-2': '9 2', 'prelude-rach': 'rachmaninoff', 'prelude-rach-5': 'rachmaninoff', canon: 'pachelbel', carmen: 'bizet toreador', 'valse-minute': 'minute waltz', scriabine: 'etude', cancan: 'offenbach', lacrimosa: 'requiem', saints: 'oh when the saints',
  'monkeys-spinning': 'tiktok singe singes', 'sneaky-snitch': 'tiktok espion', 'fluffing-duck': 'tiktok canard', wellerman: 'tiktok sea shanty marins nathan evans well herman', 'ievan-polkka': 'tiktok levan evan ivan polka loituma leek girl poireau',
  'drunken-sailor': 'marin ivre assassins creed what shall we do', 'skye-boat': 'outlander', 'lac-cygnes': 'swan lake black swan ballet signes', 'rhapsody-blue': 'gatsby', penitencier: 'johnny hallyday animals', cumparsita: 'tango',
};

const STOP = new Set('le la les l un une des de du d en et a au aux moi me m je j tu t te veux voudrais peux peut on il elle est es ce cet cette c ca qui que quoi pour sur avec dans par mon ma mes ton ta tes son sa ses ajoute ajouter ajoutes mets mettre met joue jouer joues apprendre apprends ouvre ouvrir lance lancer ecouter ecoute trouve trouver cherche chercher donne montre connais raconte mal morceau morceaux musique musiques chanson chansons partition partitions titre piano stp s il te plait merci as ai avez avoir faut faire fais fait bien encore aussi genre truc the of n op opus numero no mouvement aimerais aime bon comment pourquoi quel quelle quels quelles ou si juste voir'.split(' '));
export const near = (a, b) => {
  if (a === b) return true;
  const n = Math.min(a.length, b.length), max = n >= 8 ? 2 : n >= 5 ? 1 : 0;
  if (!max || Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const nx = [i]; for (let j = 1; j <= b.length; j++) nx[j] = Math.min(row[j] + 1, nx[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = nx; }
  return row[b.length] <= max;
};
export const words = (q) => plain(q).split(' ').filter((w) => w && !STOP.has(w)).map((w) => w.replace(/^(\d+)(e|er|eme|ere)$/, '$1'));
const size = (w) => (/^\d+$/.test(w) ? 1.5 : Math.min(8, w.length));
// songs : [{ id, title, by, lv }]. Rend les meilleurs, le plus probable d'abord ; vide si rien n'est assez proche
export function findSongs(q, songs) {
  const ws = words(q);
  if (!ws.length) return [];
  const all = ws.reduce((a, w) => a + size(w), 0);
  const l = songs.map((s) => {
    const title = words(`${s.title} ${ALSO[s.id] || ''}`), by = words(s.by || '');
    let v = 0, own = 0;
    for (const w of ws) { if (title.some((t) => near(w, t))) { v += size(w); own += size(w); } else if (by.some((t) => near(w, t))) v += size(w) * 0.9; }
    return { s, own, v: v / all, full: own / Math.max(1, words(s.title).reduce((a, w) => a + size(w), 0)) };
  }).filter((x) => x.v >= 0.6 && (x.own >= 3 || x.v >= 0.85)).sort((a, b) => b.v - a.v || b.own - a.own || b.full - a.full || (a.s.lv || 0) - (b.s.lv || 0));
  const nums = ws.filter((w) => /^\d+$/.test(w)), sure = nums.length ? l.filter((x) => { const t = words(`${x.s.title} ${ALSO[x.s.id] || ''}`); return nums.every((n) => t.includes(n)); }) : [];
  return (sure.length ? sure : l).filter((x) => x.v >= l[0].v - 0.12).map((x) => x.s);
}
