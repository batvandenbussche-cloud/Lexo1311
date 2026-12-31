// Le prof : il explique pourquoi un endroit accroche, propose quoi refaire, et répond aux messages.
// Tout se passe sur l'appareil, sans internet. Dans Claude, une vraie IA prend le relais pour les questions libres.
import { nameFr, spell } from './song.js';
import { habitName, tellHabit } from './profile.js';
import { findSongs, near, plain, words } from './find.js';
import { gauge, levelName, levelReply, relief } from './prof-level.js';

export { findSongs, plain };

const HAND = { R: 'main droite', L: 'main gauche', both: 'les deux mains' };
const sec = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} s`;

// --- pourquoi ça accroche -----------------------------------------------------------------------
// notes jouées ensemble par une main, dans l'ordre
export function groups(song, hand, a, b) {
  const out = [];
  for (const n of song.notes) {
    if (n.hand !== hand || n.beat < a - 0.02) continue;
    if (n.beat > b + 0.02) break;
    const g = out[out.length - 1];
    if (g && n.beat - g.beat < 0.04) g.notes.push(n); else out.push({ beat: n.beat, t: n.t, notes: [n] });
  }
  for (const g of out) { const m = g.notes.map((n) => n.midi); g.lo = Math.min(...m); g.hi = Math.max(...m); }
  return out;
}
const one = (song, n) => nameFr(n.step ? n : spell(n.midi, song.measures[n.m].fifths));
const name = (song, g, hand) => one(song, g.notes.reduce((x, y) => ((hand === 'R' ? y.midi > x.midi : y.midi < x.midi) ? y : x)));

// ce qui rend le passage d'une note à la suivante difficile, avec un poids
export function trouble(song, hand, p, c) {
  const out = [], leap = Math.max(c.lo - p.hi, p.lo - c.hi, p.notes.length === 1 && c.notes.length === 1 ? Math.abs(c.lo - p.lo) : 0);
  const x = { hand, from: name(song, p, hand), to: name(song, c, hand), beat: c.beat };
  if (leap >= 9) out.push({ kind: 'leap', w: 2 + leap / 12, ...x });
  if (c.notes.length >= 3) out.push({ kind: 'chord', w: 1.6 + c.notes.length * 0.25 + (p.notes.length >= 3 ? 0.3 : 0), ...x, size: c.notes.length });
  if (p.notes.length === 1 && c.notes.length === 1 && p.lo !== c.lo && leap < 9) {
    const f0 = p.notes[0].f, f1 = c.notes[0].f, up = (c.lo > p.lo) === (hand === 'R'); // vers le petit doigt
    if (up ? f1 === 1 && f0 > 1 : f0 === 1 && f1 > 1) out.push({ kind: up ? 'under' : 'over', w: 1.7, ...x });
  }
  const top = c.notes.length === 1 && c.notes[0], bare = p.notes.length === 1;
  if (c.notes.length === 2) out.push({ kind: 'pair', w: 1.3, ...x, both: [...c.notes].sort((a, b) => a.midi - b.midi).map((n) => one(song, n)) });
  if (top && [1, 3, 6, 8, 10].includes(top.midi % 12) && p.lo !== c.lo) out.push({ kind: 'black', w: 1.2, ...x });
  if (top && bare && top.f && p.lo !== c.lo) out.push({ kind: 'step', w: 1, ...x, f: top.f });
  if (c.t - p.t > 0.01 && c.t - p.t < 0.14) out.push({ kind: 'fast', w: 1.4, ...x });
  return out;
}
// spot : { a, b, hand, m, at? }. Rend { kind, hand, from, to, m, … }
export function reason(song, spot) {
  const at = spot.at ?? null, found = [], hs = spot.hand === 'both' ? ['R', 'L'] : [spot.hand];
  for (const h of hs) {
    let g = groups(song, h, spot.a - 1, spot.b);
    if (g.length && g[0].beat > spot.a - 0.02) g = groups(song, h, spot.a - 8, spot.b); // une main lente : sa note d'avant est plus loin
    for (let i = 1; i < g.length; i++) {
      if (g[i].beat < spot.a - 0.02) continue;
      if (at !== null && Math.abs(g[i].beat - at) > 0.05) continue; // seulement la note où ça s'est arrêté
      found.push(...trouble(song, h, g[i - 1], g[i]));
    }
  }
  if (spot.hand === 'both') {
    const R = groups(song, 'R', spot.a, spot.b), L = groups(song, 'L', spot.a, spot.b), same = R.filter((r) => L.some((l) => Math.abs(l.beat - r.beat) < 0.04)).length;
    if (R.length && L.length) found.push({ kind: same < Math.min(R.length, L.length) ? 'cross' : 'together', w: 2.2, hand: 'both' });
  }
  const best = found.sort((x, y) => y.w - x.w)[0];
  return { m: spot.m, hand: spot.hand, ...(best && best.w > 0.9 ? best : { kind: 'plain' }) };
}
const WHY = {
  leap: (r) => [`Grand saut${r.from === r.to ? ` d’un ${r.from} à l’autre` : `, du ${r.from} au ${r.to}`}.`, 'Regarde la touche d’arrivée avant de partir.'],
  chord: (r) => [`Accord de ${r.size} notes.`, 'Prépare ta main au-dessus des touches, puis pose tous les doigts ensemble.'],
  under: (r) => [`Passage du pouce, du ${r.from} au ${r.to}.`, 'Glisse le pouce sous la main avant d’en avoir besoin.'],
  over: (r) => [`Un doigt passe par-dessus le pouce, du ${r.from} au ${r.to}.`, 'Garde le pouce posé pendant que la main pivote.'],
  pair: (r) => (r.both[0] === r.both[1] ? [`Une octave, d’un ${r.both[0]} à l’autre.`, 'Ouvre la main avant de jouer : le pouce et le petit doigt tombent ensemble.'] : [`Deux notes ensemble : ${r.both.join(' et ')}.`, 'Pose les deux doigts d’un seul geste.']),
  black: (r) => [`Il faut aller chercher une touche noire, le ${r.to}.`, 'Avance un peu la main vers le fond du clavier.'],
  step: (r) => [`Tu passes du ${r.from} au ${r.to}.`, `Prends le ${r.to} avec le doigt ${r.f}, toujours le même.`],
  fast: () => ['Les notes sont très rapprochées.', 'Joue-les lentement, bien égales : la vitesse viendra seule.'],
  cross: () => ['Les deux mains ne jouent pas en même temps ici.', 'Compte à voix haute et repère quelle main joue la première.'],
  together: () => ['Les deux mains tombent ensemble ici.', 'Pose les deux mains sur leurs touches avant de jouer.'],
  plain: () => ['Les notes ne viennent pas encore toutes seules.', 'Dis leur nom à voix haute en les jouant.'],
};
// [ce qui se passe, quoi faire]
export const explain = (r) => WHY[r.kind](r);
export const place = (spot, two = true) => `Mesure ${spot.m + 1}${two ? `, ${HAND[spot.hand]}` : ''}`;

// --- ce qu'il sait expliquer ----------------------------------------------------------------------
const TERMS = [
  ['bemol', 'Le bémol (♭) baisse la note d’un demi-ton : on joue la touche juste à gauche, noire ou blanche. Si♭ est la touche noire à gauche du Si.'],
  ['diese', 'Le dièse (♯) monte la note d’un demi-ton : on joue la touche juste à droite, noire ou blanche. Fa♯ est la touche noire à droite du Fa.'],
  ['becarre', 'Le bécarre (♮) annule un dièse ou un bémol : on joue la touche blanche normale.'],
  ['armure|armature', 'L’armure, ce sont les dièses ou bémols écrits au début de la portée. Ils valent pour tout le morceau.'],
  ['cle de sol', 'La clé de sol sert aux notes aiguës, presque toujours la main droite. Le Sol est sur la deuxième ligne en partant du bas.'],
  ['cle de fa', 'La clé de fa sert aux notes graves, presque toujours la main gauche. Le Fa est entre les deux points, sur la quatrième ligne.'],
  ['portee', 'La portée, ce sont les cinq lignes où s’écrivent les notes. Au piano, il y en a deux : celle du haut pour la main droite, celle du bas pour la gauche.'],
  ['mesure', 'Une mesure est une petite case de musique, entre deux barres verticales. Elle contient toujours le même nombre de temps. Les numéros à l’écran sont ceux des mesures.'],
  ['passage du pouce', 'Le passage du pouce, c’est quand le pouce glisse sous la main, ou quand un doigt passe par-dessus lui, pour continuer sans s’arrêter. La main reste souple et ne tourne pas.'],
  ['touche noire|touches noires', 'Les touches noires sont les dièses et les bémols. Elles vont par groupes de deux et de trois : c’est ce qui permet de se repérer sur le clavier.'],
  ['ronde', 'La ronde dure quatre temps.'], ['blanche', 'La blanche dure deux temps.'], ['noire', 'La noire dure un temps.'],
  ['double croche|doubles croches', 'La double croche dure un quart de temps : il y en a quatre dans une noire.'], ['croche', 'La croche dure un demi-temps : il y en a deux dans une noire.'],
  ['triolet', 'Un triolet, ce sont trois notes égales dans le temps de deux. Pour le sentir, dis « tri-o-let » bien régulièrement.'],
  ['silence|soupir', 'Un silence se compte comme une note, mais sans jouer. Le soupir dure un temps.'],
  ['point|pointee', 'Un point après une note l’allonge de la moitié de sa durée. Une noire pointée dure donc un temps et demi.'],
  ['liaison', 'Deux notes de même hauteur reliées ne se jouent qu’une fois, en tenant la touche. Si les notes sont différentes, on les joue liées, sans trou.'],
  ['accord', 'Un accord, ce sont plusieurs notes jouées en même temps. Do, Mi et Sol ensemble font l’accord de Do majeur.'],
  ['arpege', 'Un arpège, ce sont les notes d’un accord jouées l’une après l’autre.'],
  ['octave', 'Une octave est la distance entre deux notes du même nom : huit touches blanches en comptant les deux.'],
  ['gamme', 'Une gamme, ce sont les notes d’une tonalité jouées dans l’ordre. Do majeur : Do Ré Mi Fa Sol La Si Do, uniquement des touches blanches.'],
  ['majeur|mineur', 'Majeur et mineur sont deux couleurs. On entend souvent le majeur comme lumineux et le mineur comme plus triste.'],
  ['tonalite', 'La tonalité dit autour de quelle note tourne le morceau, et quelles touches noires il utilise le plus.'],
  ['tempo', 'Le tempo est la vitesse du morceau, en battements par minute. À 60, il y a un battement par seconde.'],
  ['allegro|allegretto|andante|adagio|largo|lento|moderato|presto|vivace', 'Ces mots italiens disent l’allure du morceau. Largo et adagio : lent. Andante : tranquille, comme en marchant. Moderato : modéré. Allegretto et allegro : vif. Presto : très rapide.'],
  ['legato', 'Legato veut dire lié : on lâche une touche seulement quand la suivante est enfoncée.'], ['staccato', 'Staccato veut dire piqué : la note est très courte, comme si la touche brûlait. C’est un point au-dessus ou au-dessous de la note.'],
  ['nuance|nuances|forte|pianissimo|fortissimo|crescendo', 'Les nuances disent la force : p (piano) doucement, f (forte) fort. Crescendo : de plus en plus fort.'],
  ['pedale', 'La pédale de droite laisse sonner les notes. On la change en général à chaque nouvelle harmonie : relève-la quand tu joues le nouvel accord, puis renfonce-la. Apprends d’abord le passage sans pédale.'],
  ['trille', 'Un trille alterne très vite deux notes voisines. Commence lentement, avec la main souple.'],
  ['doigte|doigtes|chiffre|chiffres|numero|numeros', 'Les chiffres sont les doigts : 1 le pouce, 2 l’index, 3 le majeur, 4 l’annulaire, 5 le petit doigt. C’est pareil pour les deux mains.'],
  ['couleur|couleurs|rose|bleu|bleue', 'Rose, c’est la main droite. Bleu, c’est la main gauche. Vert, c’est une note déjà jouée.'],
  ['metronome', 'Le métronome bat les temps pour jouer régulièrement. Il aide surtout quand tu connais déjà tes notes.'],
  ['midi', 'Un fichier MIDI contient les notes d’un morceau, pas le son. C’est le plus sûr pour ajouter une partition ici, avec le MusicXML. Une photo ou un PDF marchent aussi.'],
];
// ces boutons parlent à la place de la personne : la réponse dit ce qui a changé
const FADE = { label: 'Effacer l’aide peu à peu', say: 'Je veux jouer sans l’aide de l’écran' }, LIT = { label: 'Garder tout affiché', say: 'Garde l’aide de l’écran' };
const ADVICE = [
  [/\b(mal (au|aux|a la|a mon|a ma|a mes)|(fait|font) mal|douleurs?|douloureux|crampes?|tendinite)\b/, 'Arrête-toi tout de suite et repose ta main : jouer ne doit jamais faire mal. Quand tu reprends, garde les épaules basses et le poignet souple. Si la douleur revient ou dure, montre-la à un médecin.'],
  [/\b(coordination|coordonner|independance|deux mains|mains ensemble|mains en meme temps)\b/, 'Chaque main doit d’abord marcher toute seule, sans réfléchir. Ensuite, joue les deux très lentement, deux ou trois notes à la fois, en t’arrêtant là où elles tombent ensemble. La vitesse vient en dernier.'],
  [/\b(jouer|aller|devenir|etre)\b.*\b(vite|rapide)\b|\bvitesse\b/, 'La vitesse vient des notes bien sues, pas de la force. Joue lentement et sans faute, puis un tout petit peu plus vite. Dès que ça se crispe, ralentis.'],
  [/\b(fatigue\w*|creve|epuise\w*|plus d energie)\b/, 'Arrête-toi là pour aujourd’hui : dix minutes bien faites valent mieux qu’une heure fatiguée. Et la nuit, tes doigts continuent d’apprendre.'],
  [/\b(memoire|memoriser|retenir|par coeur|oublie\w*|sans (la )?partition|sans aide|sans l ecran)\b/, (ctx) => (ctx.fade ? 'C’est en jouant sans regarder qu’on retient. Ici, l’aide de l’écran s’efface un peu plus à chaque révision : la partition seule, puis le début de chaque mesure, puis rien. Si tu bloques, la note revient. Un passage est su par cœur quand tu l’as joué sans rien, deux jours différents.' : 'On retient en rejouant. Chaque passage appris revient le lendemain, puis de plus en plus tard, juste avant que tu l’oublies. Tout reste affiché. Si tu veux jouer par cœur, je peux aussi effacer l’aide de l’écran, un peu plus à chaque révision.')],
  [/\b(en rythme|du rythme|le rythme|au rythme|compter|irregulier|pas regulier)\b/, 'Tape d’abord le rythme sur une seule touche, en comptant à voix haute, sans penser aux notes. Quand tes doigts le sentent, remets les notes. Rien ne presse : après, je te montre les notes trop longues ou trop courtes, et tu compares ta version à la bonne.'],
  [/\b(jouer|sonner?|rendre|joue) (plus |ca |bien |tres |que ce soit )*(beau|joli|musical|expressi\w*)\b|\b(ressortir|chanter|sortir)\b.*\b(melodie|main droite|theme)\b|\b(trop fort|trop forte|avec emotion|avec du sentiment)\b/, 'Fais chanter la mélodie, et joue l’autre main presque en silence. Puis laisse la phrase grandir un peu quand elle monte, et s’adoucir quand elle redescend. Au câble, je t’écoute : je te dis si la main gauche couvre la droite, ou si tu lâches trop tôt.'],
  [/\b(technique|agilite|virtuosite|delier mes doigts|muscler mes doigts)\b/, 'La technique vient d’un geste précis, pas de longs exercices. Prends l’endroit qui te gêne, joue-le lentement et sans tension, deux minutes par jour. Je peux aussi te faire un petit exercice sur ce qui revient chez toi.'],
  [/\b(combien de temps|tous les jours|par jour|souvent|regulier|progresser|m ameliorer|devenir bon|devenir forte?)\b/, 'Quinze minutes par jour valent mieux que deux heures le dimanche. Commence par ce qui accroche, pendant que tu es en forme, et finis par un passage que tu aimes.'],
  [/\b(lire|dechiffrer|lecture|solfege)\b/, 'Repère d’abord quelques notes : le Do du milieu, le Sol de la clé de sol, le Fa de la clé de fa. Lis ensuite les autres par rapport à elles. Tu peux enlever le nom des notes dans les réglages pour t’entraîner.'],
  [/\bmain gauche\b.*\b(faible|nulle|lente|mauvaise|du mal|dure?|arrive pas)\b|\bdu mal\b.*\bmain gauche\b|\b(ameliorer|muscler|entrainer)\b.*\bmain gauche\b/, 'C’est normal, elle a moins l’habitude. Commence chaque séance par elle, seule et lentement, et joue-la un peu plus fort que d’habitude pour bien l’entendre.'],
  [/\b(position|posture|assis|tabouret|poignet|poignets|tenir)\b/, 'Assieds-toi sur l’avant du tabouret, avant-bras à la hauteur du clavier, pieds au sol. Les doigts sont arrondis, comme si tu tenais une balle, et le poignet reste souple.'],
  [/\b(stress\w*|trac|peur|concert|public)\b/, 'Le trac est normal. Joue souvent devant une personne, puis deux. Prépare trois ou quatre endroits d’où tu peux repartir si tu te perds, et commence plus lentement que ton envie.'],
  [/\b(motivation|decourag\w*|j y arrive pas|j y arriverai|abandonn\w*|nul|nulle|enerv\w*|frustr\w*|marre)\b/, 'Ça arrive à tout le monde. Prends un tout petit bout, deux ou trois notes, et réussis-le. Puis arrête-toi : demain, il sera plus facile.'],
  [/\b(echauff\w*|chauffer)\b/, 'Joue cinq notes de suite, Do Ré Mi Fa Sol, aller et retour, très lentement, chaque main puis les deux. Deux minutes suffisent.'],
];
const BIO = {
  'Ludwig van Beethoven': 'Beethoven (1770-1827) est né à Bonn et a vécu à Vienne. Devenu sourd, il a continué à composer.',
  'Frédéric Chopin': 'Chopin (1810-1849) est né en Pologne et a vécu à Paris. Il a écrit presque uniquement pour le piano.',
  'Wolfgang Amadeus Mozart': 'Mozart (1756-1791) est né à Salzbourg. Il composait déjà enfant.',
  'Jean-Sébastien Bach': 'Bach (1685-1750) était organiste et compositeur en Allemagne. Le piano existait à peine : il jouait surtout l’orgue et le clavecin.',
  'Erik Satie': 'Satie (1866-1925) est un compositeur français à la musique simple et étrange. Il a joué du piano dans les cabarets de Montmartre.',
  'Claude Debussy': 'Debussy (1862-1918) est un compositeur français. Sa musique ressemble souvent à une peinture de lumière ou d’eau.',
  'Franz Liszt': 'Liszt (1811-1886), né en Hongrie, était l’un des pianistes les plus célèbres de son temps.',
  'Antonio Vivaldi': 'Vivaldi (1678-1741) était violoniste à Venise. Il est surtout connu pour Les Quatre Saisons.',
  'Sergueï Rachmaninov': 'Rachmaninov (1873-1943) était un pianiste et compositeur russe, connu pour ses très grandes mains.',
  'Franz Schubert': 'Schubert (1797-1828) a vécu à Vienne et a écrit des centaines de chansons.', 'Robert Schumann': 'Schumann (1810-1856) est un compositeur allemand. Rêverie fait partie de ses Scènes d’enfants.',
  'Johannes Brahms': 'Brahms (1833-1897) est un compositeur allemand qui a surtout vécu à Vienne.', 'Edvard Grieg': 'Grieg (1843-1907) est un compositeur norvégien.', 'Scott Joplin': 'Joplin, mort en 1917, est un pianiste américain surnommé le roi du ragtime.',
  'Alexandre Scriabine': 'Scriabine (1872-1915) est un pianiste et compositeur russe.', 'Johann Pachelbel': 'Pachelbel (1653-1706) était un organiste allemand.', 'Georges Bizet': 'Bizet (1838-1875) est un compositeur français, connu pour son opéra Carmen.',
  'Piotr Ilitch Tchaïkovski': 'Tchaïkovski (1840-1893) est un compositeur russe. On lui doit les ballets Le Lac des cygnes, La Belle au bois dormant et Casse-Noisette.',
  'George Gershwin': 'Gershwin (1898-1937) est un pianiste et compositeur américain. Rhapsody in Blue mélange le jazz et l’orchestre classique.',
  'Kevin MacLeod': 'Kevin MacLeod est un compositeur américain. Il laisse tout le monde utiliser ses musiques, à condition de le citer : c’est pour ça qu’on les entend partout sur Internet.',
  'Gerardo Matos Rodríguez': 'Matos Rodríguez (1897-1948) était uruguayen. Il était encore étudiant quand il a écrit La Cumparsita, l’un des tangos les plus connus.',
};
const MOOD = [
  [/\b(debut\w*|facile|faciles|simple|simples|commencer)\b/, ['ex-ode', 'anniversaire', 'menuet-sol', 'greensleeves'], 'Pour commencer en douceur :'],
  [/\b(noel)\b/, ['vive-le-vent', 'carol'], 'Pour Noël :'],
  [/\b(triste|tristes|melancoli\w*|sombre)\b/, ['prelude-chopin-4', 'nocturne-19', 'gnossienne-1', 'lacrimosa'], 'Plutôt tristes :'],
  [/\b(calme|calmes|doux|douce|relax\w*|dormir|rever|romanti\w*)\b/, ['gymnopedie-1', 'reverie', 'nocturne-2', 'consolation-3'], 'Calmes et doux :'],
  [/\b(joyeux|joyeuse|gai|fete|drole|amusant)\b/, ['fluffing-duck', 'monkeys-spinning', 'cancan', 'saints'], 'Pour la bonne humeur :'],
  [/\b(impression\w*|dur|durs|difficile|difficiles|virtuose|fou)\b/, ['sonate-clair-3', 'fantaisie-impromptu', 'campanella', 'etude-revolution'], 'Les plus impressionnants, et les plus durs :'],
  [/\b(tiktok|internet|meme internet|memes|moderne|modernes|youtube)\b/, ['monkeys-spinning', 'wellerman', 'sneaky-snitch', 'ievan-polkka'], 'On les entend partout sur Internet :'],
  [/\b(film|films|serie|series|jeu video|jeux video|cinema)\b/, ['lac-cygnes', 'skye-boat', 'rhapsody-blue', 'drunken-sailor'], 'Entendus dans des films, des séries ou des jeux :'],
  [/\b(connu|connus|celebre|celebres|populaire|populaires)\b/, ['elise', 'penitencier', 'marche-turque', 'korobeiniki'], 'Tout le monde les reconnaît :'],
];

// --- répondre ------------------------------------------------------------------------------------------------
const act = (label, does, arg) => ({ label, do: does, arg });
const open = (s) => act(`Apprendre ${s.title}`, 'open', s.id), hear = (s) => act('Écouter', 'hear', s.id);
export const spotAct = (w) => act(`Travailler la mesure ${w.spot.m + 1}`, 'spot', w);

// ce qui accroche dans le morceau, expliqué
export function report(ctx) {
  const weak = ctx.weak || [];
  if (!ctx.title) return { kind: 'do', text: 'Ouvre un morceau et joue un peu : je noterai les endroits où tu hésites, puis je te dirai quoi refaire.', acts: [act('Choisir un morceau', 'list')] };
  if (!weak.length) return { kind: 'do', text: ctx.started ? `Rien ne coince en ce moment dans ${ctx.title}. ${ctx.review ? 'Un passage est à réviser aujourd’hui, pour le garder.' : 'Tu peux avancer.'}` : `Je ne t’ai pas encore entendu jouer ${ctx.title}. Commence, et je te dirai ce qui accroche.`, acts: ctx.next ? [act(ctx.next, 'next')] : [] };
  const [w, ...rest] = weak, [what, how] = explain(reason(ctx.song, w.spot)), gain = w.first && w.last && w.last < w.first * 0.7 ? ` Tu progresses : tu y hésitais ${sec(w.first)}, maintenant ${sec(w.last)}.` : w.last > 0.8 ? ` Tu y perds environ ${sec(w.last)}.` : '';
  return { kind: 'do', text: `${place(w.spot, ctx.two)} : c’est là que ça accroche le plus.${gain} ${what} ${how}${rest.length ? ` Ensuite, regarde ${rest.map((x) => `la mesure ${x.spot.m + 1}`).join(' et ')}.` : ''}`, acts: [w, ...rest].slice(0, 3).map(spotAct) };
}
// ce qui revient d'un morceau à l'autre
const gymAct = (h) => act(`Un exercice pour ${habitName(h)}`, 'gym', { kind: h.kind, hand: h.hand });
export function often(ctx) {
  const [h, x] = ctx.habits || [];
  if (!h) return { kind: 'do', text: 'Je ne t’ai pas encore assez entendu pour voir ce qui revient d’un morceau à l’autre. Joue quelques séances, et je te le dirai.', acts: ctx.title ? [act(ctx.next, 'next')] : [] };
  return { kind: 'do', text: `${tellHabit(h)}${x ? ` Ensuite, il y a ${habitName(x)}.` : ''}`, acts: ctx.title ? [h, x].filter(Boolean).map(gymAct) : [] };
}
const SESSION = 'Une séance dure un quart d’heure. Deux minutes pour s’échauffer sur ce qui accrochait, huit pour avancer dans le morceau, trois pour mélanger ce que tu connais déjà, et deux pour le plaisir. Je te dis quand t’arrêter : le lendemain, ça rentre mieux.';
// le geste dont parle la personne, pour lui faire un exercice
const GESTURE = [[/\b(saut|sauts|sauter|loin)\b/, 'leap'], [/\baccords?\b/, 'chord'], [/\b(pouce|gammes?)\b/, 'thumb'], [/\b(notes doubles|doubles notes|deux notes|tierces?)\b/, 'pair'], [/\b(touches? noires?|dieses?|bemols?)\b/, 'black'], [/\b(deux mains|mains ensemble|coordination|independance)\b/, 'both']];
export function hello(ctx) {
  if (!ctx.title) return { text: 'Salut ! Dis-moi ce que tu veux jouer, ou pose-moi une question sur le piano.', acts: [] };
  const r = report(ctx);
  return ctx.weak?.length ? r : { ...r, text: `On travaille ${ctx.title}. ${r.text.startsWith('Rien') ? 'Rien ne coince en ce moment.' : 'Joue un peu, et je te dirai ce qui accroche.'}` };
}
export const chips = (ctx) => (!ctx.title && ctx.course && !ctx.course.begun ? ['Je débute au piano', 'Propose-moi un morceau connu', 'Un morceau facile'] : ctx.title ? ['Qu’est-ce que je dois refaire ?', 'Qu’est-ce que je rate souvent ?', 'Où j’en suis ?', ...(ctx.harder?.length ? ['Un morceau un peu plus dur'] : ['Propose-moi un morceau connu'])] : ['Propose-moi un morceau connu', 'Un morceau facile', 'Comment coordonner mes deux mains ?', 'C’est quoi un bémol ?']);

const NOTE = { do: 'Do', re: 'Ré', mi: 'Mi', fa: 'Fa', sol: 'Sol', la: 'La', si: 'Si' };
const WHERE = { Do: 'juste à gauche du groupe de deux touches noires', Ré: 'entre les deux touches noires du groupe de deux', Mi: 'juste à droite du groupe de deux touches noires', Fa: 'juste à gauche du groupe de trois touches noires', Sol: 'entre la première et la deuxième touche noire du groupe de trois', La: 'entre la deuxième et la troisième touche noire du groupe de trois', Si: 'juste à droite du groupe de trois touches noires' };
const has = (q, re) => re.test(q);

// kind : 'do' (une action ou une donnée de l'application), 'talk' (une explication), 'lost' (pas compris)
export function reply(text, ctx) {
  const q = plain(text), songs = ctx.songs || [], done = (t, ...acts) => ({ kind: 'do', text: t, acts }), talk = (t, ...acts) => ({ kind: 'talk', text: t, acts });
  if (!q) return done('Écris-moi ta question, ou touche une des propositions.');
  if (has(q, /^(oui|ouais|ok|okay|vas y|go|d accord|allez|c est parti|yes)( \w+)?$/) && ctx.last?.length) return { kind: 'do', text: 'C’est parti.', acts: [], run: ctx.last[0] };
  if (has(q, /^(merci|super|genial|parfait|cool|top)\b/) && q.split(' ').length < 5) return done('Avec plaisir. On continue ?');
  if (has(q, ADVICE[0][0])) return talk(ADVICE[0][1]);
  if (has(q, /^(salut|bonjour|bonsoir|coucou|hello|hey|yo)\b/) && q.split(' ').length < 4) { const h = hello(ctx); return { kind: 'do', ...h }; }
  if (has(q, /\b(tu sais faire quoi|que sais tu faire|a quoi tu sers|aide moi$|^aide$|comment tu marches)\b/)) return done('Je te dis où tu bloques et quoi refaire, je remarque ce qui revient d’un morceau à l’autre, je te fais un exercice, je trouve des morceaux, je règle l’application et j’explique la musique.');

  // qui débute, ou veut apprendre à lire : le cours, là où la personne en est
  const lire = has(q, /\b(apprendre|apprends|savoir|sais pas|sais pas encore|arrive pas) (a )?(lire|dechiffrer)\b/), novice = lire || has(q, /\b(jamais (fait|joue|touche)|grande? debutante?|(je suis|suis) (un |une )?debutante?|je debute|debuter le piano|(apprendre|commencer) (le|a jouer du|a jouer au|du) piano|par ou (je )?(commence\w*|debute\w*)|(le|les|un|des|mon|mes|ton|tes|du|quel|quels|prendre) (cours|lecons?)|lecon (suivante|de piano)|cours de piano)\b/);
  if (novice && !has(q, /\b(morceaux?|dur|durs|difficile|difficiles|longtemps|combien)\b/)) { const c = ctx.course; return done(`${lire ? 'Le cours t’apprend à lire les notes une par une, en jouant.' : 'Le cours part de zéro : de petites leçons, du premier Do à ton premier vrai morceau.'}${c?.begun && c.next ? ` Tu en es à la leçon « ${c.next} ».` : ''}`, act(c?.begun ? 'Reprendre le cours' : 'Voir le cours', 'course', lire ? 'portee' : null)); }

  const n = q.match(/\b(ou est|ou se trouve|c est ou|c est quoi|quelle touche|trouver|trouve|comment jouer|jouer|joue|note|touche)\b(?: \w+)? (do|re|mi|fa|sol|la|si)( diese| bemol)?$/);
  if (n && (n[2] !== 'la' || n[3] || / la la$| le la$| un la$/.test(q))) { const base = NOTE[n[2]], alt = n[3]?.trim(); return talk(`${base}${alt === 'diese' ? '♯' : alt === 'bemol' ? '♭' : ''} : ${alt ? `la touche juste à ${alt === 'diese' ? 'droite' : 'gauche'} du ${base}. Le ${base} est ` : 'la touche blanche '}${WHERE[base]}.`); }
  const who = Object.keys(BIO).find((k) => q.split(' ').some((w) => w.length > 3 && near(w, plain(k).split(' ').pop())));
  if (who && has(q, /\b(qui|c est qui|parle moi)\b/)) return talk(BIO[who]);

  const how = has(q, /\b(comment|conseil|conseils|astuce|pourquoi)\b/), what = has(q, /\b(c est quoi|c quoi|quoi un|quoi une|qu est ce qu|veut dire|signifie|definition|explique|a quoi sert)\b/);
  // un endroit précis passe avant tout le reste
  const hand = has(q, /\bmain gauche\b/) ? 'L' : has(q, /\bmain droite\b/) ? 'R' : has(q, /\b(deux mains|mains ensemble)\b/) ? 'both' : null;
  const bar = q.match(/\bmesures? (\d+)\b/);
  if (bar && ctx.title && !what) { const m = +bar[1]; return m >= 1 && m <= ctx.measures ? done(`Mesure ${m}${hand ? `, ${HAND[hand]}` : ''}.`, act(`Travailler la mesure ${m}`, 'measure', { m: m - 1, hand })) : done(`${ctx.title} va de la mesure 1 à la mesure ${ctx.measures}.`); }
  const num = q.match(/\bpassage (\d+)\b/);
  if (num && ctx.passages && !what) { const k = +num[1]; return k >= 1 && k <= ctx.passages ? done(`Passage ${k}.`, ...(has(q, /\b(ecouter|ecoute|entendre)\b/) ? [act(`Écouter le passage ${k}`, 'passage', { i: k - 1, step: 'listen' })] : []), act(`Travailler le passage ${k}`, 'passage', { i: k - 1 })) : done(`${ctx.title} compte ${ctx.passages} passage${ctx.passages > 1 ? 's' : ''}.`); }
  if (has(q, /\btouches?\b.*\b(s allument? (plus|pas)|s etei\w*|sont eteintes)\b/)) return ctx.fade ? done('C’est l’option « Jouer sans l’aide de l’écran » : les touches s’éteignent quand les notes sont sues. Si tu bloques, la note revient.', LIT) : done('La touche à jouer s’allume toujours. Si tu ne vois pas le clavier, choisis « Les deux » dans Réglages, à la ligne Affichage.');
  // réglages et commandes
  if (!how && !what) {
    const off = has(q, /\b(enleve|enlever|coupe|couper|retire|retirer|cache|cacher|desactive|sans|arrete|arreter|stop|plus de)\b/);
    const cmd = (t, does, arg) => ({ kind: 'do', text: t, acts: [], run: act('', does, arg) });
    // en plein exercice, « ça va trop vite » parle des notes ; « l'application va trop vite », de l'allure
    if (has(q, /\b(mon allure|l allure|apprendre (plus|moins) (vite|lentement|doucement|tranquillement)|(apprentissage|appli|application) (va|vas|est|avance|avances) (beaucoup |bien |un peu |vraiment )?(trop|plus) (vite|lentement|rapide|lent|lente))\b/) || (!ctx.run && has(q, /\b(ca|cela|tu|il) (va|vas|est|avance|avances) (beaucoup |bien |un peu |vraiment )?(trop|plus) (vite|lentement|rapide|lent|lente)\b/))) return done('Tu choisis ton allure : tranquille, normale ou rapide. Elle décide du nombre d’étapes, des répétitions et du nouveau par jour. Dans tous les cas, le morceau attend chaque note.', act('Changer mon allure', 'way'), ...(ctx.run ? [act('Ralentir cet exercice', 'speed', -0.1)] : []));
    if (!ctx.run && has(q, /\b(plus lent\w*|trop lent\w*|ralenti\w*|moins vite|trop vite|trop rapide|plus vite|accelere\w*|plus rapide)\b/)) return done('Pendant un exercice, je peux régler la vitesse des notes. Pour apprendre plus tranquillement, ou plus vite, change ton allure.', act('Changer mon allure', 'way'), ...(ctx.next ? [act(ctx.next, 'next')] : []));
    if (ctx.title && has(q, /^(commence\w*|lance\w*|demarre\w*|fais|on fait|go|reprends?|reprendre|continue\w*)?( moi)?( ma| la| une)? ?seance( du jour)?$/)) return cmd(ctx.over ? 'Ta séance du jour est faite. On continue un peu.' : 'C’est parti.', ctx.over ? 'next' : 'session');
    // en plein exercice : reprendre ce qui est en cours, passer l'étape, ou laisser tout le passage
    if (ctx.run && has(q, /^(on )?(continue|reprend)\w*$/)) return cmd('On continue.', 'resume');
    if (ctx.title && has(q, /^(je (veux|voudrais) |on )?(joue|travaille|apprend|refai)\w* (le|ce|un|mon) passage$/)) return cmd('On continue.', ctx.run ? 'resume' : 'next');
    if (ctx.title && has(q, /^(le )?passage (suivant|d apres)$|^((on|je) )?(veux )?(passe\w*|saute\w*|laisse\w*|change\w*|va|aller) (moi )?((au|le|ce|de) )?(prochain )?passage( suivant| d apres| prochain)?$/)) return ctx.run ? cmd('On passe au suivant.', 'skip', true) : cmd('On continue.', 'next');
    if (ctx.title && has(q, /^((a )?la suite|suivante?|etape suivante)$|^((on|je) )?(veux )?(passe\w*|saute\w*)( ca| cette etape| l etape| a la suite| la suite| a la suivante| a l etape suivante| au suivant| a autre chose)?$/)) return ctx.run ? cmd('On passe à la suite.', 'skip') : cmd('On continue.', 'next');
    if (ctx.title && !ctx.run && has(q, /^((on )?(continue|reprend|recommence|refai)\w*)$/)) return cmd('On continue.', 'next');
    if (ctx.run && has(q, /^((on )?recommence\w*|refais|depuis le debut|(on )?reprends? (depuis le|au) debut)( depuis le debut| au debut)?$/)) return cmd('On reprend au début.', 'again');
    if (has(q, /^(stop|pause|arrete|arrete toi|arreter)$/)) return cmd('Pause.', 'pause');
    if (ctx.title && (has(q, /\b(ecouter|ecoute|entendre|montre\w*|joue moi|me joue\w*)\b/) || (has(q, /\bjoue\w*\b/) && !has(q, /\b(je|j|on)\b.*\bjoue/))) && has(q, /\b(passage|modele|extrait|exemple)\b/)) return cmd('Écoute.', 'model');
    if (ctx.run && has(q, /\b(plus lent\w*|ralenti\w*|moins vite|trop vite|trop rapide)\b/)) return { kind: 'do', text: 'Je ralentis.', acts: [act('Changer mon allure', 'way')], run: act('', 'speed', -0.1) };
    if (ctx.run && has(q, /\b(plus vite|accelere\w*|trop lent\w*|plus rapide)\b/)) return { kind: 'do', text: 'J’accélère un peu.', acts: [act('Changer mon allure', 'way')], run: act('', 'speed', 0.1) };
    // l'aide de l'écran : « jouer sans aide » l'efface peu à peu, « remets l'aide » ou « rallume les touches » la garde
    const less = has(q, /\bsans (l )?(aide|ecran)\b/), aid = less || has(q, /\baide (de|a) l ecran\b|\b(allumer?|rallumer?|allumes|rallumes|eteindre|eteins|allumees|eteintes)\b.*\btouches\b|\btouches\b.*\b(allumees|eteintes|s allument|s eteignent)\b/);
    if (aid && has(q, /\b(veux|voudrais|mets|met|mettre|remets|remettre|garde|garder|active|activer|allumer?|rallumer?|eteindre|eteins|jouer|passer?|option)\b/) || (aid && off)) {
      const stop = has(q, /\b(enleve|enlever|retire|retirer|desactive|coupe|couper|arrete|arreter|plus)\b/), on = less ? !stop : has(q, /\b(eteindre|eteins|eteintes|s eteignent)\b/) || (off && !has(q, /\bplus\b.*\betei/));
      return { kind: 'do', text: on ? 'C’est fait. Les touches s’éteindront à la deuxième reprise, puis la partition s’effacera un peu plus à chaque révision. Si tu bloques, la note revient.' : 'C’est fait. Tout reste affiché, et les touches à jouer s’allument toujours.', acts: [], run: act('', 'set', ['fade', on]) };
    }
    for (const [re, key, label] of [[/\bmetronome\b/, 'metro', 'Métronome'], [/\b(noms? des notes|noms?)\b/, 'names', 'Nom des notes'], [/\b(doigtes?|numeros? des doigts|chiffres)\b/, 'fingers', 'Numéros de doigts'], [/\b(voix|parler|parle)\b/, 'voice', 'Guide parlé']]) if (has(q, re) && (off || has(q, /\b(mets|met|mettre|active|activer|affiche|afficher|montre|remets|allume)\b/))) return { kind: 'do', text: `C’est fait. ${label} : ${off ? 'coupé' : 'activé'}.`, acts: [], run: act('', 'set', [key, !off]) };
  }
  if (has(q, /\b(micro|microphone)\b/) && !has(q, /\b(cable|usb|bluetooth)\b/)) return done('Pose l’appareil sur le piano ou juste à côté, et monte un peu le son si le piano est numérique, sans casque. J’écoute seulement les notes de piano, même s’il y a un peu de bruit. Si une note ne passe pas, rejoue-la franchement. Avec beaucoup de bruit, le câble reste plus sûr.', act('Régler le micro', 'source'));
  if (has(q, /\b(cable|micro|usb|bluetooth|brancher|branche|connecter)\b/)) return done('Branche le câble dans la prise « USB to Host » du piano, puis dans ta tablette, et allume le piano. Sur iPad, il faut ouvrir Lexo Piano dans l’application gratuite MIDIWeb Browser. Tu peux aussi jouer au micro.', act('Choisir le câble ou le micro', 'source'));
  // la durée : celle du morceau, ou d'un travail qui n'en finit pas
  if (ctx.song && has(q, /\b(combien|quelle|quel)\b.*\b(dure|duree|long|longue)\b/) && (has(q, /\b(ce|le|cette|la) (morceau|musique|chanson|partition)\b/) || !words(q.replace(/\b(combien|temps|dure|duree|long|longue)\b/g, ' ')).length)) { const m = Math.max(1, Math.round(ctx.song.duration / 60)); return done(`${ctx.title} dure environ ${m} minute${m > 1 ? 's' : ''}, à sa vraie vitesse.`, ...(ctx.next ? [act(ctx.next, 'next')] : [])); }
  if (ctx.title && has(q, /\b(trop|tres|super|hyper|vraiment|si|tellement) (long|longue|longtemps)\b|^c est long$/)) return done(ctx.run ? 'Tu peux passer à la suite, ou t’arrêter là : tout est gardé.' : 'Arrête-toi quand tu veux : tout est gardé, et tu reprendras au même endroit. L’allure décide aussi du nombre d’étapes.', ...(ctx.run ? [act('Passer à la suite', 'skip')] : []), act('Changer mon allure', 'way'));
  if (has(q, /\bseances?\b/)) return done(SESSION, ...(ctx.title && !ctx.over ? [act(ctx.going ? 'Reprendre ma séance' : 'Commencer ma séance', 'session')] : []));
  if (has(q, /\b(souvent|toujours|tout le temps|en general|chaque morceau|tous (mes|les) morceaux|reviens?|revient|points? faibles?|defauts?|habitudes?)\b/) && has(q, /\b(rate\w*|bloque\w*|trompe\w*|plante\w*|erreurs?|fautes?|coince\w*|accroche\w*|faibles?|defauts?|habitudes?|revient|du mal|galere)\b/)) return often(ctx);
  if (ctx.title && has(q, /\b(exercices?|entraine\w*|entrainer)\b/) && !what) {
    const g = GESTURE.find(([re]) => has(q, re))?.[1], side = has(q, /\bgauche\b/) ? 'L' : has(q, /\bdroite\b/) ? 'R' : null, h = g ? { kind: g, hand: g === 'both' ? null : side || ctx.habits?.find((x) => x.kind === g)?.hand || 'R' } : ctx.habits?.find((x) => !side || x.hand === side);
    if (h) return done(`Deux minutes, pas plus. ${tellHabit({ ...h, rate: 0.2, usual: 0.2 }).split('. ').pop()}`, gymAct(h));
    return done('Dis-moi ce qui te gêne, ou choisis :', ...['leap', 'chord', 'thumb'].map((kind) => gymAct({ kind, hand: side || 'R' })));
  }
  if (ctx.title && has(q, /\b(par coeur|sans aide)\b/) && has(q, /\b(je (le |la )?(sais|connais)|combien|ou j en suis|deja)\b/)) return done(ctx.hearts ? `${ctx.hearts > 1 ? `Tu sais ${ctx.hearts} passages` : 'Tu sais un passage'} par cœur, sur ${ctx.total}.${ctx.fade ? ' Les autres y viendront : l’aide s’efface un peu plus à chaque révision.' : ''}` : ctx.fade ? 'Pas encore. Un passage est su par cœur quand tu l’as joué sans aucune aide, deux jours différents. L’aide s’efface un peu plus à chaque révision.' : 'Je ne peux pas encore le dire : ici, tout reste affiché. Pour jouer par cœur, je peux effacer l’aide de l’écran, un peu plus à chaque révision.', ...(ctx.fade ? [] : [FADE]), ...(ctx.next ? [act(ctx.next, 'next')] : []));
  // plus dur, plus facile, une version plus simple, le niveau d'un morceau
  const open1 = songs.find((s) => (ctx.rec ? s.id === ctx.rec.id : s.title === ctx.title)), g = gauge(text, songs, open1);
  // « je veux travailler la main gauche, c'est plus simple » : la main d'abord
  const oneHand = () => done(`D’accord, ${HAND[hand]}.`, act(`Travailler ${hand === 'both' ? 'les deux mains' : `la ${HAND[hand]}`}`, 'hand', hand));
  if (hand && ctx.title && !how && !what && g.say && has(q, /\b(travaill\w*|jouer?|faire|fais|refaire|reprendre|apprendre|commence\w*|juste|que|seulement|lance|veux|mets)( (juste|que|seulement|avec|par|d abord|la|ma|les|a))* (main (gauche|droite)|deux mains|mains ensemble)\b/)) return oneHand();
  const about = levelReply(g, ctx, { done, talk, act, open, hear, who, hand: hand === 'both' ? null : hand, define: what, mood: (i) => done(MOOD[i][2], ...MOOD[i][1].map((id) => songs.find((s) => s.id === id)).filter(Boolean).map(open)) });
  if (about) return about;
  // trop dur : on le sait avant de chercher un morceau, sinon « ce morceau est trop dur » en proposerait de plus durs
  const hard = g.moan || (g.part && ['more', 'top'].includes(g.how)) || has(q, /\b(arrive pas|bloque\w*|coince\w*|galere\w*)\b/), whole = g.moan && !g.part && (g.self || g.piece || g.hits.includes(open1)), where = has(q, /\b(ou|quel endroit|quels endroits|quelles? mesures?|quels? passages?)\b/);
  if (hand && ctx.title && !how && !what && has(q, /\b(travailler|jouer|faire|fais|refaire|reprendre|apprendre|juste|que|seulement|lance|veux|mets)\b/)) return oneHand();

  if (ctx.title && has(q, /\baime (pas|plus) (ce|le) passage\b/)) return done('Tu peux le garder pour plus tard.', ...(ctx.run ? [act('Passer à un autre passage', 'skip', true)] : ctx.next ? [act(ctx.next, 'next')] : []));

  const mood = hard ? null : MOOD.find((m) => has(q, m[0])), ask = !g.moan && has(q, /\b(propose\w*|recommande\w*|conseille\w*|suggere\w*|idee|idees|quel morceau|quoi jouer|que jouer|un morceau|des morceaux|une musique|des musiques|des sons|un son|autre morceau|apres|ensuite|prochain)\b/);
  const hits = findSongs(has(q, /\bsonate\b/) ? text : q.replace(/\b(faciles?|simples?)\b/g, ' '), songs), wants = has(q, /\b(ajoute\w*|mets|mettre|met|veux|voudrais|aimerais|tu as|t as|as tu|cherche\w*|joue moi|jouer|apprendre|ouvre|ouvrir|lance\w*|trouve\w*|ecouter|ecoute|request|demande|connais|jouer)\b/), generic = has(q, /\b(morceau|morceaux|musiques?|chansons?|sons?|trucs?|noel|chose)\b/) || (!!mood && words(text).every((w) => has(w, mood[0])));
  // après celui-ci : le même niveau, pas encore commencé
  if (ctx.title && has(q, /\b(apres|ensuite|prochain|autre morceau|aime (pas|plus) (ce|le) (morceau|son))\b/) && (ask || generic)) {
    const lv = songs.find((s) => s.title === ctx.title)?.lv || 2, l = songs.filter((s) => s.title !== ctx.title && s.lv && Math.abs(s.lv - lv) < 1).sort((a, b) => (b.by === ctx.by) - (a.by === ctx.by)).slice(0, 3);
    if (l.length) return done(`Après ${ctx.title}, au même niveau :`, ...l.map(open));
  }
  if (mood && generic && who) {
    const l = songs.filter((s) => s.by === who).sort((a, b) => (mood === MOOD[5] ? -1 : 1) * ((a.lv || 0) - (b.lv || 0))).slice(0, 4);
    if (l.length) return done(`De ${who}, ${mood === MOOD[5] ? 'les plus durs' : 'les plus abordables'} d’abord :`, ...l.map(open));
  }
  const exact = !(mood && generic) && hits.length && hits.length <= 4;
  if (exact && !what && (wants || !how) && !(ask && mood && hits.length > 1)) {
    const s = hits[0];
    if (hits.length === 1 || words(s.title).every((w) => words(text).some((x) => near(x, w)))) return done(`Oui, je l’ai : ${s.title}${s.by ? `, ${s.by}` : ''}${levelName(s) ? `, niveau ${levelName(s)}` : ''}.`, open(s), hear(s));
    return done('J’ai plusieurs morceaux qui correspondent :', ...hits.slice(0, 4).map(open));
  }
  if (hits.length > 4 && !what && !how) return done(`J’en ai ${hits.length}. Voici les plus abordables :`, ...[...hits].sort((a, b) => (a.lv || 0) - (b.lv || 0)).slice(0, 4).map(open));
  if (ask || (mood && generic)) {
    const m = mood || MOOD[6], l = m[1].map((id) => songs.find((s) => s.id === id)).filter(Boolean);
    if (l.length) return done(m[2], ...l.map(open));
  }

  // où ça bloque, où on en est
  if (has(q, /\b(progres|progresse|avancement|pourcent|pourcentage)\b|\bje joue (bien|mal)$|\bje joue bien\b|\bou (j en suis|en suis je|j en etais)\b|\bcombien (il me reste|de passages)\b/)) return ctx.title ? done(`${ctx.title} : ${ctx.pct || 0} % appris, ${ctx.learned} passage${ctx.learned > 1 ? 's' : ''} sur ${ctx.total}${ctx.hearts ? `, dont ${ctx.hearts > 1 ? `${ctx.hearts} sus` : 'un su'} par cœur` : ''}.${ctx.due ? ` ${ctx.due > 1 ? `${ctx.due} passages sont` : 'Un passage est'} à rejouer aujourd’hui.` : ''}${ctx.fixed?.length ? ` Tu as déjà réglé ${ctx.fixed.length > 1 ? `${ctx.fixed.length} endroits difficiles` : `la mesure ${ctx.fixed[0].m + 1}`}.` : ''}`, ...(ctx.next ? [act(ctx.next, 'next')] : [])) : done('Ouvre un morceau, et je te dirai où tu en es.', act('Choisir un morceau', 'list'));
  if (has(q, /\bpourquoi\b/) && has(q, /\b(bloque\w*|arrive|rate\w*|hesite\w*|dur|difficile|accroche|coince)\b/) && ctx.weak?.length) { const w = ctx.weak[0], [a, b] = explain(reason(ctx.song, w.spot)); return { kind: 'talk', text: `${place(w.spot, ctx.two)}. ${a} ${b}`, acts: [spotAct(w)] }; }
  const tip = ADVICE.slice(1).find((x) => has(q, x[0]));
  if (tip && (how || !has(q, /\b(refaire|retravailler)\b/)) && !what) return typeof tip[1] === 'function' ? talk(tip[1](ctx), ...(ctx.fade ? [] : [FADE])) : talk(tip[1], ...(ctx.weak?.length ? [spotAct(ctx.weak[0])] : []));
  if (what && has(q, /\b(un|le|les|des) passages?\b/) && !has(q, /\bpouce\b/)) return talk('Un passage, c’est une phrase de la musique, quelques mesures qui vont ensemble. On apprend un passage à la fois, puis on les relie.');
  // trop dur : où ça accroche, et le droit de le laisser pour plus tard
  if (hard && ctx.run && !whole && !where && !ctx.weak?.length) return done('On peut le laisser, et y revenir plus tard : souvent, ça rentre mieux après une nuit.', act('Passer à un autre passage', 'skip', true));
  if (hard && ctx.title && (whole || (!ctx.weak?.length && !where))) return relief(ctx, { done, act, open });
  if (hard || has(q, /\b(refaire|retravailler|travailler|accroche\w*|trompe\w*|erreur|erreurs|faute|fautes|rate\w*|du mal|mal joue|joue mal|probleme|problemes|ameliorer|dois je faire|je fais quoi|faire maintenant|hesite\w*|(comprends? pas|explique moi|comment (jouer|faire|apprendre|travailler)) (ce|le|un) passage)\b/)) { const l = report(ctx); return hard && ctx.run ? { ...l, acts: [...l.acts.slice(0, 2), act('Passer à un autre passage', 'skip', true)] } : l; }

  // une note, un mot de musique, le morceau
  let left = q;
  const terms = TERMS.filter(([k]) => { const re = new RegExp(`\\b(${k.split('|').map((x) => (/[sx]$/.test(x) ? x : `${x}s?`)).join('|')})\\b`), y = re.test(left); left = left.replace(re, ' '); return y; }).map((t) => t[1]), term = terms.length && [0, terms.slice(0, 2).join(' ')];
  if (term && (what || how || q.split(' ').length <= 3 || has(q, /\bquoi\b/))) return talk(term[1]);
  if (who && what) return talk(BIO[who]);
  if (ctx.title && (has(q, /\b(ce|le) morceau\b/) || has(q, /\bqui a (compose|ecrit|fait)\b/) || has(q, /\bcompositeur\b/))) return talk(`${ctx.title}${ctx.by ? `, de ${ctx.by}` : ''}.${BIO[ctx.by] ? ` ${BIO[ctx.by]}` : ''}`);
  if (term) return talk(term[1]);
  const name = words(text).join(' '), short = q.split(' ').length <= 4 && !has(q, /\b(quel\w*|qui|quoi|quand|pourquoi|comment|combien|est ce)\b/);
  if (name && ((wants && !how && !what) || short)) return { kind: 'lost', song: true, text: `Je n’ai pas de morceau « ${name} ». Les chansons récentes ont des droits d’auteur, je ne peux pas les fournir. Mais tu peux acheter le fichier du morceau et l’ajouter : il reste chez toi. Je note ta demande.`, acts: [act('Où le trouver', 'shop', name), act('Ajouter un morceau', 'import'), act('Chercher dans les morceaux', 'list')] };
  return { kind: 'lost', text: 'Là, je ne sais pas répondre. Je connais tes endroits difficiles, les morceaux, les réglages et les mots de la musique. Je note ta question.', acts: [] };
}

// ce qu'on dit à la vraie IA, quand la page en offre une
export function brief(ctx) {
  const weak = (ctx.weak || []).map((w) => { const [a, b] = explain(reason(ctx.song, w.spot)); return `- ${place(w.spot, ctx.two)} : ${a} Conseil : ${b}${w.last ? ` Hésitation : ${sec(w.last)}.` : ''}`; });
  return `Tu es le prof de piano de l'application Lexo Piano. Tu parles à la personne en français simple, tu la tutoies, sans deviner son genre. Réponds en 1 à 4 phrases courtes, sans markdown, sans emoji. Sois concret : dis exactement quoi faire. N'invente rien sur sa façon de jouer : tu ne connais que ce qui est écrit ici, et tu ne vois pas ses mains. En cas de douleur, dis d'arrêter et de voir un médecin si ça dure.
Dans l'application, le morceau attend toujours la personne à chaque note. Étapes d'un passage : main droite, main gauche, les deux mains (d'abord les notes où elles se retrouvent, puis l'essentiel, puis tout), un peu plus fluide${ctx.fade ? `, puis sans l'aide de l'écran. L'aide s'efface un peu plus à chaque révision, un autre jour ; si la personne bloque, la note revient. Un passage est su par cœur quand il a été joué sans aucune aide deux jours différents.` : `. Un passage appris revient le lendemain, puis de plus en plus tard. Tout reste affiché : les touches à jouer s'allument toujours. Une option des réglages, éteinte, efface peu à peu cette aide pour jouer par cœur.`}
Une séance dure un quart d'heure : 2 minutes sur ce qui accrochait, 8 de nouveau, 3 de révision mélangée, 2 pour le plaisir. Au-delà, mieux vaut s'arrêter et revenir le lendemain.
Tu peux proposer un bouton avec l'outil « proposer » (au plus trois), seulement si c'est utile. N'annonce jamais avoir lancé quelque chose : la personne touche le bouton.
${ctx.title ? `Morceau ouvert : ${ctx.title}${ctx.by ? ` (${ctx.by})` : ''}, ${ctx.pct || 0} % appris, ${ctx.learned} passages sur ${ctx.total}.\nEndroits où ça accroche :\n${weak.join('\n') || 'aucun repéré'}${ctx.hearts ? `\nPassages sus par cœur : ${ctx.hearts}.` : ''}` : 'Aucun morceau ouvert.'}
Ce qui revient dans tous ses morceaux : ${ctx.habits?.length ? ctx.habits.slice(0, 3).map((h) => `${habitName(h)} (geste ${h.kind}, main ${h.hand || 'les deux'})`).join(', ') : 'pas encore assez joué pour le dire'}.
Morceaux disponibles (identifiant : titre, auteur, niveau de 1 à 4) :
${(ctx.songs || []).map((s) => `${s.id} : ${s.title}${s.by ? `, ${s.by}` : ''}${s.lv ? `, ${s.lv}` : ''}`).join('\n')}
Un autre morceau ne peut être ajouté que par la personne, avec un fichier MIDI ou MusicXML, ou en scannant sa partition (photo ou PDF).`;
}
