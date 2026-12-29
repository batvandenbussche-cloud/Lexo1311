// Le parcours débutant, du premier Do au premier vrai morceau. Rien que du contenu : course.js le joue.
// Une leçon est une suite de petites étapes :
//   voir   : une phrase et une image, parfois avec du son (play)
//   trouve : chercher des touches. any : dans n'importe quelle octave. show : 'names' (noms écrits), 'lit' (touche allumée), rien (de tête). hear : on l'entend, on la rejoue
//   lis    : une note sur la portée, à trouver sur le clavier
//   joue   : une petite mélodie, dans l'écran d'exercice. r, l : les mains. duo : ce que l'application joue avec la personne
//   morceau : un vrai morceau de la bibliothèque
// Les airs : c4 = do du milieu, :2 = deux temps, /3 = doigt 3, + = ensemble, r = silence, | = mesure.

const CLAIR = 'c4 c4 c4 d4 | e4:2 d4:2 | c4 e4 d4 d4 | c4:4', CLAIR_L = 'c3 c3 c3 d3 | e3:2 d3:2 | c3 e3 d3 d3 | c3:4';
const VENT = 'e4 e4 e4:2 | e4 e4 e4:2 | e4 g4 c4 d4 | e4:4 | f4 f4 f4 f4 | f4 e4 e4 e4 | g4 g4 f4 d4 | c4:4';
const ODE = 'e4 e4 f4 g4 | g4 f4 e4 d4 | c4 c4 d4 e4 | e4:2 d4:2 | e4 e4 f4 g4 | g4 f4 e4 d4 | c4 c4 d4 e4 | d4:2 c4:2';
const ODE_L = 'e3 e3 f3 g3 | g3 f3 e3 d3 | c3 c3 d3 e3 | e3:2 d3:2 | e3 e3 f3 g3 | g3 f3 e3 d3 | c3 c3 d3 e3 | d3:2 c3:2';
const ODE_B = 'c3:4 | g3:4 | c3:4 | g3:4 | c3:4 | g3:4 | c3:4 | g3:2 c3:2', ODE_C = 'C | G | C | C G | C | G | C | G C';
const SAINTS1 = 'r c4 e4 f4 | g4:4 | r c4 e4 f4 | g4:4 | r c4 e4 f4 | g4:2 e4:2 | c4:2 e4:2 | d4:4';
const SAINTS2 = 'r e4 e4 d4 | c4:3 c4 | e4:2 g4 g4 | f4:4 | r:2 e4 f4 | g4:2 e4:2 | c4:2 d4:2 | c4:4';
const SAINTS_B = 'c3:4 | c3:4 | c3:4 | c3:4 | c3:4 | c3:4 | c3:4 | g3:4 | c3:4 | c3:4 | c3:4 | f3:4 | f3:4 | c3:4 | c3:2 g3:2 | c3:4';
const TABAC = 'c4 d4 e4 c4 | d4:2 d4 e4 | f4:2 f4:2 | e4:2 e4:2 | c4 d4 e4 c4 | d4:2 d4 e4 | f4:2 g4:2 | c4:4';
const JACQUES = 'c4 d4 e4 c4 | c4 d4 e4 c4 | e4 f4 g4:2 | e4 f4 g4:2';
const MAMAN = 'c4/1 c4/1 g4/4 g4/4 | a4/5 a4/5 g4:2/4 | f4/4 f4/4 e4/3 e4/3 | d4/2 d4/2 c4:2/1 | g4/5 g4/5 f4/4 f4/4 | e4/3 e4/3 d4:2/2 | g4/5 g4/5 f4/4 f4/4 | e4/3 e4/3 d4:2/2 | c4/1 c4/1 g4/4 g4/4 | a4/5 a4/5 g4:2/4 | f4/4 f4/4 e4/3 e4/3 | d4/2 d4/2 c4:2/1';
const VALSE = 'c4 e4 g4 | g4:2 e4 | f4 e4 d4 | e4:3 | c4 e4 g4 | g4:2 f4 | e4 d4 d4 | c4:3';
const ELISE = 'r:4 e5/5 d#5/4 | e5/5 d#5/4 e5/5 b4/2 d5/4 c5/3 | a4:2/1 r c4/1 e4/2 a4/4 | b4:2/5 r e4/1 g#4/3 b4/4 | c5:2/5 r e4/1 e5/5 d#5/4 | e5/5 d#5/4 e5/5 b4/2 d5/4 c5/3 | a4:2/1 r c4/1 e4/2 a4/4 | b4:2/5 r e4/1 c5/5 b4/4 | a4:6/3';
const ELISE_D = 'r:6 | r:6 | a2 e3 a3 r:3 | e2 e3 g#3 r:3 | a2 e3 a3 r:3 | r:6 | a2 e3 a3 r:3 | e2 e3 g#3 r:3 | a2 e3 a3:4';
const GAMME = 'c4/1 d4/2 e4/3 f4/1 | g4/2 a4/3 b4/4 c5/5 | c5/5 b4/4 a4/3 g4/2 | f4/1 e4/3 d4/2 c4/1', GAMME_L = 'c3/5 d3/4 e3/3 f3/2 | g3/1 a3/3 b3/2 c4/1 | c4/1 b3/2 a3/3 g3/1 | f3/2 e3/3 d3/4 c3/5';
// les quatre accords, dans l'ordre de beaucoup de chansons d'aujourd'hui
const POP = 'c4+e4+g4:4 | g3+b3+d4:4 | a3+c4+e4:4 | f3+a3+c4:4', POP2 = 'c4+e4+g4:2 c4+e4+g4:2 | g3+b3+d4:2 g3+b3+d4:2 | a3+c4+e4:2 a3+c4+e4:2 | f3+a3+c4:2 f3+a3+c4:2';
const POP_B = 'c3:4 | g2:4 | a2:4 | f2:4', POP_A = 'c3/5 g3/2 c4/1 g3/2 | g2/5 d3/2 g3/1 d3/2 | a2/5 e3/2 a3/1 e3/2 | f2/5 c3/2 f3/1 c3/2';
const POP_M = 'e5 g5 e5 d5 | d5 b4 g4:2 | c5 e5 c5 a4 | c5:2 a4:2 | e5 g5 e5 d5 | d5 b4 g4:2 | c5 e5 c5 a4 | c5:4';
const twice = (s) => `${s} | ${s}`;

export const CHAPTERS = [
  { id: 'clavier', title: 'Trouver ses touches', scene: 'ex-prelude', lessons: [
    { id: 'main', title: 'Poser la main', sub: 'S’asseoir, et le numéro des doigts', min: 3, steps: [
      { k: 'voir', t: 'Bienvenue. Dans quelques leçons, tu joueras déjà des airs que tout le monde connaît.', art: { kb: { on: 'c4 d4 e4 f4 g4', hand: 'R' } }, play: 'c4:.5 e4:.5 g4:.5 c5:1.5' },
      { k: 'voir', t: 'Assieds-toi au milieu du clavier. Le dos droit, les épaules basses, les avant-bras à la hauteur des touches.', art: { sit: 1 } },
      { k: 'voir', t: 'Arrondis la main, comme si tu tenais une balle. Tu joues avec le bout des doigts.', art: { ball: 1 } },
      { k: 'voir', t: 'Chaque doigt a un numéro. Le pouce est le 1, le petit doigt est le 5, aux deux mains.', art: { hands: 'both' } },
      { k: 'trouve', t: 'Pose la main droite sur cinq touches blanches qui se suivent, où tu veux. Joue-les une par une, du pouce au petit doigt.', walk: 5, art: { hands: 'R' } },
      { k: 'trouve', t: 'Et maintenant, dans l’autre sens : du petit doigt au pouce.', walk: -5, art: { hands: 'R' } },
    ] },
    { id: 'noires', title: 'La carte du clavier', sub: 'Les touches noires, le grave et l’aigu', min: 3, steps: [
      { k: 'voir', t: 'Regarde les touches noires. Elles vont par deux, puis par trois, tout le long du clavier. C’est ta carte.', art: { kb: { group: 'both', wide: 1 } } },
      { k: 'trouve', t: 'Joue deux touches noires qui vont par deux.', group: 2, art: { kb: { group: 2, wide: 1 } } },
      { k: 'trouve', t: 'Trouve un autre groupe de deux.', group: 2, other: 1 },
      { k: 'trouve', t: 'Maintenant, joue un groupe de trois touches noires.', group: 3, art: { kb: { group: 3, wide: 1 } } },
      { k: 'trouve', t: 'Tout à gauche, le son est grave. Joue une touche tout à gauche.', zone: 'low' },
      { k: 'trouve', t: 'Tout à droite, le son est aigu. Joue une touche tout à droite.', zone: 'high' },
    ] },
    { id: 'do', title: 'Le Do', sub: 'La première note, et ton point de départ', min: 3, learn: 'c4', steps: [
      { k: 'voir', t: 'Le Do est juste à gauche des deux touches noires.', art: { kb: { group: 2, on: 'c3 c4 c5', names: 1, wide: 1 } }, play: 'c4:2' },
      { k: 'trouve', t: 'Joue un Do.', want: 'c4', any: 1 },
      { k: 'trouve', t: 'Joue un autre Do.', want: 'c4', any: 1, other: 1 },
      { k: 'voir', t: 'Le Do au milieu du piano s’appelle le Do du milieu. C’est ton point de départ.', art: { kb: { on: 'c4', names: 1, wide: 1 } }, play: 'c4:2' },
      { k: 'trouve', t: 'Joue le Do du milieu, avec le pouce droit.', want: 'c4 c4', show: 'names' },
    ] },
    { id: 'doremi', title: 'Do, Ré, Mi', sub: 'Ta première mélodie', min: 5, learn: 'c4 d4 e4', steps: [
      { k: 'voir', t: 'À droite du Do, il y a le Ré, entre les deux touches noires. Puis le Mi.', art: { kb: { on: 'c4 d4 e4', names: 1 } }, play: 'c4 d4 e4' },
      { k: 'trouve', t: 'Pouce sur Do, doigt 2 sur Ré, doigt 3 sur Mi. Joue les notes que je te demande.', want: 'c4 d4 e4 d4 c4 e4', show: 'names', ask: 1 },
      { k: 'trouve', t: 'Encore, sans les noms écrits sur les touches.', want: 'd4 c4 e4 d4 e4 c4', ask: 1 },
      { k: 'joue', t: 'Voici Au clair de la lune. Les notes tombent sur les touches : joue-les quand elles arrivent en bas. Je t’attends à chaque note.', title: 'Au clair de la lune', r: twice(CLAIR), pos: 'c4', duo: twice('C | C G | C G | C'), style: 'arp', look: 'keys', bpm: 96 },
    ] },
    { id: 'fasol', title: 'Fa et Sol', sub: 'Cinq notes, cinq doigts', min: 6, learn: 'f4 g4', steps: [
      { k: 'voir', t: 'Le Fa est juste à gauche des trois touches noires. Le Sol est à côté.', art: { kb: { group: 3, on: 'f4 g4', names: 1 } }, play: 'f4 g4' },
      { k: 'trouve', t: 'Doigt 4 sur Fa, petit doigt sur Sol. Joue les notes que je te demande.', want: 'f4 g4 f4 g4', show: 'names', ask: 1 },
      { k: 'trouve', t: 'Les cinq notes, dans le désordre.', want: 'c4 g4 e4 f4 d4 g4 c4', ask: 1 },
      { k: 'joue', t: 'Voici le refrain de Vive le vent.', title: 'Vive le vent', r: VENT, pos: 'c4', duo: 'C | C | C | C | F | C | G | C', style: 'pompe', look: 'keys', bpm: 120 },
    ] },
    { id: 'lasi', title: 'La, Si, et on recommence', sub: 'Toutes les notes du piano', min: 6, learn: 'a4 b4', steps: [
      { k: 'voir', t: 'Après le Sol viennent La et Si. Ensuite, on recommence : Do, Ré, Mi. Sept noms, toujours dans le même ordre.', art: { kb: { on: 'c4 d4 e4 f4 g4 a4 b4 c5', names: 1, wide: 1 } }, play: 'c4:.6 d4:.6 e4:.6 f4:.6 g4:.6 a4:.6 b4:.6 c5:1.5' },
      { k: 'trouve', t: 'Joue les notes que je te demande, où tu veux sur le piano.', want: 'a4 b4 c4 a4 b4', any: 1, show: 'names', ask: 1 },
      { k: 'trouve', t: 'De tête, maintenant.', want: 'b4 f4 a4 d4 g4 b4 e4', any: 1, ask: 1 },
      { k: 'trouve', t: 'Le perroquet : écoute, puis rejoue. La première note est un Do.', want: 'c4 d4 e4', hear: 1 },
      { k: 'trouve', t: 'Encore une. Elle commence aussi par Do.', want: 'c4 e4 g4', hear: 1 },
      { k: 'joue', t: 'Voici Ah, vous dirai-je maman. La main glisse un peu, regarde les numéros des doigts.', title: 'Ah ! vous dirai-je, maman', r: MAMAN, duo: 'C | F C | F C | G C | C F | C G | C F | C G | C | F C | F C | G C', style: 'arp', look: 'keys', bpm: 100 },
    ] },
  ] },
  { id: 'rythme', title: 'Donner du rythme', scene: 'entertainer', lessons: [
    { id: 'noire', title: 'Notes courtes, notes longues', sub: 'La noire, la blanche et la ronde', min: 6, steps: [
      { k: 'voir', t: 'Une noire dure un temps. Une blanche en dure deux. Une ronde en dure quatre.', art: { values: 'c4 c4 c4 c4 | c4:2 c4:2 | c4:4' }, play: 'c4 c4 c4 c4 c4:2 c4:2 c4:4' },
      { k: 'voir', t: 'Pour une note longue, garde la touche enfoncée pendant que tu comptes.', art: { values: 'e4 e4 d4:2 | c4:4' }, play: 'e4 e4 d4:2 c4:4' },
      { k: 'joue', t: 'Regarde la longueur des notes qui tombent : plus c’est long, plus tu tiens.', title: 'Courtes et longues', r: 'c4 c4 c4:2 | d4 d4 d4:2 | e4 d4 c4 d4 | c4:4', pos: 'c4', duo: 'C | G | C G | C', style: 'arp', look: 'keys', bpm: 90 },
      { k: 'joue', t: 'Voici l’Ode à la joie.', title: 'Ode à la joie', r: ODE, pos: 'c4', duo: ODE_C, style: 'pompe', look: 'both', bpm: 108 },
    ] },
    { id: 'mesure', title: 'Compter les temps', sub: 'La mesure, et les silences', min: 6, steps: [
      { k: 'voir', t: 'La musique se compte par paquets, les mesures. Ici, quatre temps par mesure : un, deux, trois, quatre.', art: { values: 'c4 d4 e4 f4 | g4:2 e4:2' }, play: 'c4 d4 e4 f4 g4:2 e4:2' },
      { k: 'voir', t: 'Parfois, la mélodie se tait un moment. C’est un silence, et il se compte aussi.', art: { values: 'r c4 e4 f4 | g4:4' }, play: 'r c4 e4 f4 g4:4' },
      { k: 'joue', t: 'Voici Oh when the saints. Elle commence par un silence.', title: 'Oh when the saints', r: SAINTS1, pos: 'c4', duo: 'C | C | C | C | C | C | C | G', style: 'pompe', look: 'both', bpm: 126 },
      { k: 'joue', t: 'Et la fin de la chanson.', title: 'Oh when the saints, la fin', r: SAINTS2, pos: 'c4', duo: 'C | C | C | F | F | C | C G | C', style: 'pompe', look: 'both', bpm: 126 },
    ] },
    { id: 'valse', title: 'À trois temps', sub: 'Le balancement de la valse', min: 4, steps: [
      { k: 'voir', t: 'Certaines musiques se balancent à trois temps : un, deux, trois. Le premier temps est le plus lourd.', art: { values: 'c4 e4 g4 | g4:2 e4', num: 3 }, play: 'c4 e4 g4 g4:2 e4' },
      { k: 'joue', t: 'Une petite valse. Appuie un peu plus sur le premier temps.', title: 'Petite valse', r: VALSE, pos: 'c4', duo: 'C | C | G | C | C | G | G | C', style: 'pompe', num: 3, look: 'both', bpm: 120 },
    ] },
  ] },
  { id: 'lire', title: 'Lire les notes', scene: 'invention-13', lessons: [
    { id: 'portee', title: 'La portée', sub: 'Cinq lignes, et le Do du milieu', min: 5, read: 'c4 d4 e4', steps: [
      { k: 'voir', t: 'La musique s’écrit sur cinq lignes : c’est la portée. Plus la note est haute, plus elle est à droite sur le clavier.', art: { staff: { notes: 'c4 e4 g4 b4 d5', names: 1 }, kb: { on: 'c4 e4 g4 b4 d5', names: 1 } }, play: 'c4:.7 e4:.7 g4:.7 b4:.7 d5:1.5' },
      { k: 'voir', t: 'Le Do du milieu a sa petite ligne à lui, sous la portée.', art: { staff: { notes: 'c4', names: 1 }, kb: { on: 'c4', names: 1 } }, play: 'c4:2' },
      { k: 'voir', t: 'Le Ré est juste sous la portée. Le Mi est posé sur la première ligne.', art: { staff: { notes: 'c4 d4 e4', names: 1 }, kb: { on: 'c4 d4 e4', names: 1 } }, play: 'c4 d4 e4' },
      { k: 'lis', t: 'Quelle est cette note ? Joue-la.', set: 'c4 d4 e4', n: 7 },
      { k: 'joue', t: 'Lis et joue. Les noms ne sont plus écrits, mais tu les connais.', title: 'Première lecture', r: 'c4 d4 e4 d4 | c4 e4 d4:2 | e4 d4 c4 d4 | c4:4', pos: 'c4', duo: 'C | C G | C G | C', style: 'arp', look: 'sheet', names: 0, bpm: 84 },
    ] },
    { id: 'crans', title: 'Un cran, une touche', sub: 'Lire sans tout recompter', min: 5, read: 'f4 g4', steps: [
      { k: 'voir', t: 'Quand la note monte d’un cran, tu montes d’une touche. Une ligne, un espace, une ligne.', art: { staff: { notes: 'c4 d4 e4 f4 g4', names: 1 }, kb: { on: 'c4 d4 e4 f4 g4', names: 1 } }, play: 'c4 d4 e4 f4 g4' },
      { k: 'voir', t: 'Le Sol est ton deuxième repère : la clé de sol s’enroule autour de sa ligne.', art: { staff: { notes: 'g4', names: 1, line: 'g4' }, kb: { on: 'g4', names: 1 } }, play: 'g4:2' },
      { k: 'lis', t: 'Do en bas, Sol au milieu : pars du repère le plus proche.', set: 'c4 g4 f4 e4 d4', n: 9 },
      { k: 'joue', t: 'Lis et joue J’ai du bon tabac.', title: 'J’ai du bon tabac', r: TABAC, pos: 'c4', duo: 'C | G | G | C | C | G | F G | C', style: 'pompe', look: 'sheet', names: 0, bpm: 112 },
    ] },
    { id: 'haut', title: 'Jusqu’au Do aigu', sub: 'La, Si et Do sur la portée', min: 5, read: 'a4 b4 c5', steps: [
      { k: 'voir', t: 'On continue de monter : La, Si, et le Do aigu, dans le troisième espace.', art: { staff: { notes: 'g4 a4 b4 c5', names: 1 }, kb: { on: 'g4 a4 b4 c5', names: 1 } }, play: 'g4 a4 b4 c5' },
      { k: 'lis', t: 'Trois repères : le Do du milieu, le Sol, le Do aigu.', set: 'c5 b4 a4 g4 c4', n: 9 },
      { k: 'lis', t: 'Toutes les notes, dans le désordre.', set: 'c4 d4 e4 f4 g4 a4 b4 c5', n: 10 },
      { k: 'joue', t: 'Lis et joue Frère Jacques.', title: 'Frère Jacques', r: JACQUES, pos: 'c4', duo: 'C | C | C | C', style: 'arp', look: 'sheet', names: 0, bpm: 104 },
    ] },
  ] },
  { id: 'gauche', title: 'La main gauche', scene: 'clair-de-lune-b', lessons: [
    { id: 'miroir', title: 'La gauche en miroir', sub: 'Les mêmes notes, plus bas', min: 5, learn: 'c3 d3 e3 f3 g3', steps: [
      { k: 'voir', t: 'La main gauche est le miroir de la droite. Son petit doigt est à gauche, son pouce à droite.', art: { hands: 'both' } },
      { k: 'voir', t: 'Pose le petit doigt gauche sur le Do, juste en dessous du Do du milieu. Le pouce arrive sur le Sol.', art: { kb: { on: 'c3 d3 e3 f3 g3', names: 1, hand: 'L', wide: 1 } }, play: 'c3 d3 e3 f3 g3' },
      { k: 'trouve', t: 'Avec la main gauche, joue les notes que je te demande.', want: 'c3 g3 e3 d3 f3 c3', ask: 1, hand: 'L', low: 1 },
      { k: 'joue', t: 'Au clair de la lune, avec la main gauche.', title: 'Au clair, main gauche', l: twice(CLAIR_L), posL: 'c3', look: 'keys', bpm: 92 },
    ] },
    { id: 'clefa', title: 'La clé de fa', sub: 'Lire la main gauche', min: 6, read: 'c3 d3 e3 f3 g3', steps: [
      { k: 'voir', t: 'La main gauche a sa propre portée, avec la clé de fa. Ses deux points entourent la ligne du Fa.', art: { staff: { clef: 'f', notes: 'f3', names: 1, line: 'f3' }, kb: { on: 'f3', names: 1, hand: 'L', wide: 1 } }, play: 'f3:2' },
      { k: 'voir', t: 'Autour du Fa : le Sol au-dessus, puis Mi, Ré et Do en dessous.', art: { staff: { clef: 'f', notes: 'c3 d3 e3 f3 g3', names: 1 }, kb: { on: 'c3 d3 e3 f3 g3', names: 1, hand: 'L', wide: 1 } }, play: 'c3 d3 e3 f3 g3' },
      { k: 'lis', t: 'Quelle est cette note ? Joue-la avec la main gauche.', set: 'f3 g3 c3 e3 d3', n: 9, clef: 'f' },
      { k: 'joue', t: 'L’Ode à la joie, main gauche.', title: 'Ode, main gauche', l: ODE_L, posL: 'c3', look: 'both', bpm: 96 },
    ] },
    { id: 'basse', title: 'Accompagner', sub: 'La gauche soutient la mélodie', min: 4, steps: [
      { k: 'voir', t: 'Le plus souvent, la main gauche joue peu de notes, mais des notes longues. C’est la basse.', art: { values: 'c3:4 | g3:4', left: 1 }, play: 'c3:4 g3:4' },
      { k: 'joue', t: 'Cette fois, c’est moi qui joue la mélodie, et toi qui m’accompagnes. Deux notes suffisent : Do et Sol.', title: 'Tu accompagnes', l: ODE_B, posL: 'c3', duo: ODE, look: 'both', bpm: 108, mic: 'Cette fois, tu joues la basse de l’Ode à la joie. Deux notes suffisent : Do et Sol.' },
      { k: 'joue', t: 'Pareil, avec Oh when the saints. Une troisième note arrive : le Fa.', title: 'La basse des Saints', l: SAINTS_B, posL: 'c3', duo: `${SAINTS1} | ${SAINTS2}`, look: 'both', bpm: 126 },
    ] },
  ] },
  { id: 'deux', title: 'Les deux mains', scene: 'arabesque-1', lessons: [
    { id: 'tour', title: 'Chacune son tour', sub: 'Une main répond à l’autre', min: 4, steps: [
      { k: 'voir', t: 'Pose les deux mains : pouce droit sur le Do du milieu, petit doigt gauche sur le Do d’en dessous.', art: { kb: { on: 'c4 d4 e4 f4 g4', left: 'c3 d3 e3 f3 g3', names: 1, hand: 'R', wide: 1 } } },
      { k: 'joue', t: 'La main droite pose une question, la main gauche répond.', title: 'Question, réponse', r: 'c4 d4 e4:2 | r:4 | e4 f4 g4:2 | r:4 | g4 f4 e4 d4 | c4:4', l: 'r:4 | c3 d3 e3:2 | r:4 | e3 f3 g3:2 | r:4 | c3:4', pos: 'c4', posL: 'c3', hands: 'both', look: 'both', bpm: 96 },
    ] },
    { id: 'ensemble', title: 'Ensemble', sub: 'Une note longue sous la mélodie', min: 6, steps: [
      { k: 'joue', t: 'D’abord la main droite.', title: 'Main droite', r: 'c4 d4 e4 c4 | d4 e4 f4 d4 | e4 f4 g4 e4 | d4:2 c4:2', pos: 'c4', look: 'both', bpm: 92 },
      { k: 'joue', t: 'Puis la main gauche : elle tient chaque note.', title: 'Main gauche', l: 'c3:4 | g3:4 | c3:4 | g3:2 c3:2', posL: 'c3', look: 'both', bpm: 92 },
      { k: 'joue', t: 'Les deux ensemble. Sur le premier temps, les deux mains tombent en même temps.', title: 'Les deux mains', r: 'c4 d4 e4 c4 | d4 e4 f4 d4 | e4 f4 g4 e4 | d4:2 c4:2', l: 'c3:4 | g3:4 | c3:4 | g3:2 c3:2', pos: 'c4', posL: 'c3', hands: 'both', look: 'both', bpm: 88 },
      { k: 'joue', t: 'En miroir : les mêmes doigts bougent en même temps aux deux mains.', title: 'En miroir', r: 'c4 d4 e4 f4 | g4:2 e4:2 | g4 f4 e4 d4 | c4:4', l: 'g3 f3 e3 d3 | c3:2 e3:2 | c3 d3 e3 f3 | g3:4', pos: 'c4', posL: 'c3', hands: 'both', look: 'both', bpm: 84 },
    ] },
    { id: 'ode2', title: 'L’Ode à deux mains', sub: 'Mélodie et basse ensemble', min: 7, steps: [
      { k: 'joue', t: 'La main droite, pour te la remettre dans les doigts.', title: 'Ode, main droite', r: ODE, pos: 'c4', look: 'both', bpm: 104 },
      { k: 'joue', t: 'La main gauche : une note par mesure.', title: 'Ode, main gauche', l: ODE_B, posL: 'c3', look: 'both', bpm: 104 },
      { k: 'joue', t: 'Les deux mains. Prends ton temps, je t’attends.', title: 'Ode à la joie, à deux mains', r: ODE, l: ODE_B, pos: 'c4', posL: 'c3', hands: 'both', look: 'both', bpm: 96 },
    ] },
    { id: 'premier', title: 'Ton premier morceau', sub: 'L’Ode à la joie, la vraie', min: 5, steps: [
      { k: 'voir', t: 'Tu lis, tu joues à deux mains, tu connais les touches. Tu peux apprendre ton premier morceau.', art: { hands: 'both' } },
      { k: 'morceau', id: 'ex-ode', level: 'easy', t: 'Voici l’Ode à la joie en entier. Je la découpe en petits passages, et on les apprend un par un.' },
    ] },
  ] },
  { id: 'chansons', title: 'Les accords des chansons', scene: 'rhapsody-blue', lessons: [
    { id: 'accord', title: 'Trois notes d’un coup', sub: 'Ton premier accord', min: 4, steps: [
      { k: 'voir', t: 'Un accord, ce sont plusieurs notes jouées ensemble. Do, Mi, Sol : c’est l’accord de Do.', art: { kb: { on: 'c4 e4 g4', names: 1, finger: '1 3 5' } }, play: 'c4 e4 g4 c4+e4+g4:3' },
      { k: 'trouve', t: 'Doigts 1, 3 et 5. Joue les trois notes ensemble.', want: 'c4+e4+g4 c4+e4+g4', show: 'names' },
      { k: 'voir', t: 'Garde la même forme de main, et déplace-la : tu obtiens un autre accord. Do, puis Sol, puis La mineur, puis Fa.', art: { kb: { on: 'c4 e4 g4', names: 1, finger: '1 3 5' } }, play: `${POP.replace(/:4/g, ':2').replace(/ \|/g, '')}` },
      { k: 'joue', t: 'Un accord par mesure. La main garde sa forme et se déplace.', title: 'Quatre accords', r: POP, look: 'both', bpm: 72, triad: 1 },
    ] },
    { id: 'quatre', title: 'Quatre accords, mille chansons', sub: 'La suite des tubes d’aujourd’hui', min: 6, steps: [
      { k: 'voir', t: 'Des centaines de chansons d’aujourd’hui tiennent sur ces quatre accords : Do, Sol, La mineur, Fa.', art: { kb: { on: 'c4 e4 g4', names: 1, finger: '1 3 5' } }, play: `${POP.replace(/:4/g, ':2').replace(/ \|/g, '')}` },
      { k: 'joue', t: 'La main gauche joue la basse : une note grave par accord.', title: 'La basse', l: twice(POP_B), look: 'both', bpm: 80 },
      { k: 'joue', t: 'Les accords à droite, deux fois chacun.', title: 'Les accords', r: twice(POP2), duo: POP_M, look: 'both', bpm: 80, triad: 1 },
      { k: 'joue', t: 'Les deux ensemble. Ferme les yeux et imagine quelqu’un qui chante par-dessus.', title: 'Comme dans une chanson', r: twice(POP), l: twice(POP_B), hands: 'both', duo: POP_M, look: 'both', bpm: 76, triad: 1 },
    ] },
    { id: 'arpege', title: 'Casser l’accord', sub: 'Le style des ballades', min: 6, steps: [
      { k: 'voir', t: 'Au lieu de jouer les notes ensemble, joue-les l’une après l’autre. Ça s’appelle un arpège, et ça sonne tout de suite comme une ballade.', art: { kb: { left: 'c3 g3 c4', names: 1, wide: 1, fingerL: '5 2 1' } }, play: 'c3 g3 c4 g3 c3 g3 c4 g3' },
      { k: 'joue', t: 'Petit doigt, doigt 2, pouce, doigt 2. Toujours le même geste.', title: 'L’arpège', l: POP_A, duo: 'e5 g5 e5 d5 | d5 b4 g4:2 | c5 e5 c5 a4 | c5:4', look: 'both', bpm: 88 },
      { k: 'joue', t: 'L’arpège à gauche, l’accord tenu à droite.', title: 'La ballade', r: 'e4/1+g4/2+c5/5:4 | d4/1+g4/3+b4/5:4 | c4/1+e4/2+a4/5:4 | c4/1+f4/3+a4/5:4', l: POP_A, hands: 'both', look: 'both', bpm: 80 },
      { k: 'voir', t: 'Si ton piano a des pédales, essaie celle de droite : les notes continuent de sonner. Relève-la à chaque changement d’accord.', art: { pedal: 1 } },
    ] },
  ] },
  { id: 'loin', title: 'Aller plus loin', scene: 'roi-montagne', lessons: [
    { id: 'croches', title: 'Les croches', sub: 'Deux notes dans un temps', min: 5, steps: [
      { k: 'voir', t: 'Une croche dure un demi-temps. Il en faut deux pour faire une noire.', art: { values: 'c4 c4 c4:.5 c4:.5 c4:.5 c4:.5' }, play: 'c4 c4 c4:.5 c4:.5 c4:.5 c4:.5' },
      { k: 'joue', t: 'Frère Jacques en entier. Les croches arrivent sur « sonnez les matines ».', title: 'Frère Jacques', r: `${JACQUES} | g4:.5/4 a4:.5/5 g4:.5/4 f4:.5/3 e4/2 c4/1 | g4:.5/4 a4:.5/5 g4:.5/4 f4:.5/3 e4/2 c4/1 | c4/2 g3/1 c4:2/2 | c4/2 g3/1 c4:2/2`, duo: 'C | C | C | C | C | C | C G | C', style: 'bloc', look: 'both', bpm: 92 },
    ] },
    { id: 'dieses', title: 'Les touches noires', sub: 'Dièses et bémols', min: 7, learn: 'c#4 d#4 f#4 g#4 a#4', steps: [
      { k: 'voir', t: 'Un dièse, c’est la touche juste à droite. Fa dièse est la touche noire à droite du Fa.', art: { staff: { notes: 'f4 f#4', names: 1 }, kb: { on: 'f4 f#4', names: 1 } }, play: 'f4 f#4:2' },
      { k: 'voir', t: 'Un bémol, c’est la touche juste à gauche. Si bémol est la touche noire à gauche du Si.', art: { staff: { notes: 'b4 bb4', names: 1 }, kb: { on: 'b4 bb4', names: 1 } }, play: 'b4 bb4:2' },
      { k: 'trouve', t: 'Joue les notes que je te demande.', want: 'f#4 c#4 bb4 g#4 eb4 f#4', any: 1, ask: 1 },
      { k: 'joue', t: 'Tu reconnais ? C’est le début de la Lettre à Élise, avec Ré dièse et Sol dièse.', title: 'La lettre à Élise, le début', r: ELISE, duo: ELISE_D, num: 6, half: 1, look: 'both', bpm: 104 },
    ] },
    { id: 'gamme', title: 'Passer le pouce', sub: 'La gamme de Do', min: 6, steps: [
      { k: 'voir', t: 'Pour jouer plus de cinq notes de suite, le pouce passe sous la main. Un, deux, trois, puis le pouce.', art: { kb: { on: 'c4 d4 e4 f4 g4 a4 b4 c5', names: 1, finger: '1 2 3 1 2 3 4 5' } }, play: 'c4:.7 d4:.7 e4:.7 f4:.7 g4:.7 a4:.7 b4:.7 c5:1.5' },
      { k: 'joue', t: 'La gamme de Do, main droite. Glisse le pouce dès que le doigt 3 a joué.', title: 'Gamme, main droite', r: GAMME, look: 'both', bpm: 84 },
      { k: 'joue', t: 'Main gauche. Ici, c’est le doigt 3 qui passe par-dessus le pouce.', title: 'Gamme, main gauche', l: GAMME_L, look: 'both', bpm: 84 },
    ] },
    { id: 'choisir', title: 'À toi de choisir', sub: 'Un vrai morceau, à ton goût', min: 5, steps: [
      { k: 'voir', t: 'Bravo, tu as fini le parcours débutant. Tu as tout ce qu’il faut pour apprendre de vrais morceaux.', art: { hands: 'both' } },
      { k: 'choix', t: 'Choisis celui qui te fait envie. Je te l’apprends dans sa version facile, petit bout par petit bout.', of: ['greensleeves', 'anniversaire', 'saints', 'bella-ciao', 'wellerman', 'vive-le-vent', 'cucaracha', 'elise'] },
    ] },
  ] },
];
export const LESSONS = CHAPTERS.flatMap((c, i) => c.lessons.map((l) => ({ ...l, chapter: i })));

// ce que la voix dit pendant les leçons, en plus des consignes
const NAMES = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
export const EXTRA = [
  ...[...NAMES, 'Do dièse', 'Mi bémol', 'Fa dièse', 'Sol dièse', 'Si bémol'].map((n) => `Joue un ${n}.`), ...NAMES.map((n) => `C’est un ${n}.`), 'C’est une touche noire.',
  'Va plus à droite.', 'Va plus à gauche.', 'C’est bien un Do, mais pas celui du milieu.', 'C’est la bonne note, mais plus à droite.', 'C’est la bonne note, mais plus à gauche.', 'La touche s’allume, joue-la.',
  'Une touche par doigt : elles se suivent.', 'Écoute bien.', 'À toi.', 'Avant de commencer, quelques notes que tu connais.', 'Leçon finie.', 'Encore plus à gauche.', 'Encore plus à droite.', 'Celles-là vont par trois.', 'Celles-là vont par deux.', 'Cherche une touche noire.', 'Un autre, ailleurs sur le clavier.',
  'Parfait.', 'Oui.', 'C’est ça.', 'Écoute ce que ça donne avec un accompagnement.', 'Repose-toi un peu, ou continue.', 'Joue les notes ensemble.',
];
export const TEXTS = [...new Set([...LESSONS.flatMap((l) => l.steps.flatMap((s) => [s.t, s.mic])), ...EXTRA].filter(Boolean).flatMap((t) => t.replace(/([.!?])\s+/g, '$1\n').split('\n')))];
