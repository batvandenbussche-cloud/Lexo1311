// La voix qui guide : des phrases enregistrées, jouées par l'application comme les notes du piano.
// On n'utilise pas la voix de l'appareil : sur iPad, elle coupe le micro.
// [fichier, ce que dit la voix, ce qui la déclenche dans le texte affiché si c'est différent]
export const LINES = [
  ['droite', 'Main droite, notes roses.', /^Main droite(, notes roses)?$/], ['gauche', 'Main gauche, notes bleues.', /^Main gauche, notes bleues$/],
  ['gauche-m', 'La main gauche, maintenant.', /^Main gauche maintenant$/], ['deux', 'Les deux mains ensemble.'], ['deux-m', 'Les deux mains maintenant.'],
  ['fluide', 'Maintenant, un peu plus fluide.'], ['droite-f', 'Main droite, un peu plus fluide.'], ['gauche-f', 'Main gauche, un peu plus fluide.'], ['toujours', 'Je t’attends toujours à chaque note.'], ['alasuite', 'Joue-les à la suite.'], ['audition', 'Comme en audition : le morceau avance sans t’attendre.'],
  ['temps', 'Prends ton temps, je t’attends.'], ['attends', 'Je t’attends à chaque note.'], ['notes-ok', 'Les notes y sont.'], ['doigts', 'Encore une fois, pour les avoir dans les doigts.'], ['veux', 'Joue quand tu veux.', /^Joue quand tu veux/],
  ['relie', 'On relie ce passage au précédent.', /^On relie ce passage/], ['colle', 'On le colle au passage d’avant.'], ['ici', 'C’est là que ça accrochait.', /que ça accrochait$/], ['reprend', 'On la reprend, puis on repart d’un peu avant.'],
  ['entier', 'Le morceau en entier, maintenant.', /^Le morceau en entier/], ['connais', 'Tu connais chaque passage.'],
  ['mal', 'Tu as eu un peu de mal ici.', /^Tu as eu du mal/], ['hesite', 'Tu as hésité ici.', /^Tu as hésité/], ['bouge', 'Le rythme bouge un peu ici.', /^Le rythme bouge/],
  ['seule', 'On reprend cette main seule.'], ['que-ca', 'On ne travaille que ça.'], ['bien', 'Bien.'], ['endroit', 'Au même endroit, avec les deux mains.'], ['tout', 'Maintenant, tout le passage.'], ['repare', 'L’endroit est réparé.'],
  ['tout-p', 'On reprend tout le passage.'], ['repose', 'On laisse reposer, on y reviendra.'], ['le-passage', 'On reprend le passage.'], ['bouts', 'On le prend par petits bouts.'], ['fragment', 'Fragment suivant.'],
  ['encore', 'Encore une fois.'], ['avance', 'Tu joues un peu en avance.'], ['retard', 'Tu joues un peu en retard.'], ['propre', 'Propre !'], ['vite', 'On accélère un peu.', /^On passe à/], ['lent', 'On ralentit un peu.', /^On redescend à/],
  ['ecoute', 'Écoute-le encore une fois.'], ['toi', 'À toi.'], ['rond', 'Touche le bouton rond quand tu veux.'], ['joue', 'Bien joué.'], ['bravo', 'Bravo.'], ['superbe', 'Superbe.'], ['beau', 'Très beau.'], ['sans', 'Sans une hésitation !'], ['continue', 'On continue.', /^On continue/],
  ['dur', 'Voici un des passages les plus durs.', /un des plus durs$/],
  ['laisse', 'On laisse ce passage pour l’instant, on y reviendra.', /^On laisse le passage/], ['suivant', 'On passe au suivant.', /^Voici le passage/], ['retente', 'On retente un passage laissé de côté.', /^On (retente|revient)/],
  ['revision', 'La révision est faite.', /^Révision faite$/], ['appris', 'Ce passage est appris !', /^Passage appris$/], ['termine', 'Ce passage est terminé.', /^Passage terminé$/], ['vu', 'Tu as vu tout le morceau.'], ['joue-tout', 'Joue-le en entier.'], ['tient', 'Ce passage tient bien.'], ['ensemble', 'Ces passages tiennent ensemble.'], ['vient', 'Ça vient.'],
  ['saut', 'C’est un grand saut.', /^Grand saut/], ['regarde', 'Regarde la touche d’arrivée avant de partir.'], ['accord', 'C’est un accord.', /^Accord de/], ['prepare', 'Prépare ta main au-dessus des touches, puis pose tous les doigts ensemble.'],
  ['pouce', 'C’est le passage du pouce.', /^Passage du pouce/], ['glisse', 'Glisse le pouce sous la main avant d’en avoir besoin.'], ['dessus', 'Un doigt passe par-dessus le pouce.', /^Un doigt passe/], ['pivote', 'Garde le pouce posé pendant que la main pivote.'],
  ['paire', 'Deux notes ensemble.', /^Deux notes ensemble/], ['geste', 'Pose les deux doigts d’un seul geste.'], ['noire', 'Il faut aller chercher une touche noire.', /^Il faut aller chercher/], ['fond', 'Avance un peu la main vers le fond du clavier.'], ['meme', 'Prends toujours le même doigt ici.', /^Prends le .* toujours le même$/],
  ['serre', 'Les notes sont très rapprochées.'], ['egales', 'Joue-les lentement, bien égales : la vitesse viendra seule.'], ['decale', 'Les deux mains ne jouent pas en même temps ici.'], ['compte', 'Compte à voix haute et repère quelle main joue la première.'],
  ['tombent', 'Les deux mains tombent ensemble ici.'], ['pose', 'Pose les deux mains sur leurs touches avant de jouer.'], ['seules', 'Les notes ne viennent pas encore toutes seules.'], ['nom', 'Dis leur nom à voix haute en les jouant.'], ['large', 'Maintenant, avec un peu d’avant et d’après.'],
  ['debranche', 'Ton piano s’est débranché.'], ['cable', 'Rebranche le câble, puis touche le bouton rond.'], ['guide', 'Je te guide à voix haute.'],
  ['rdv', 'Joue seulement les notes où les deux mains tombent ensemble.'], ['grises', 'Les notes grises attendront.'], ['principales', 'Une main en entier, et seulement les notes principales de l’autre.'], ['tape', 'Tape seulement le rythme, sur une seule touche.'],
  ['part-seule', 'Avec la partition seule.'], ['allume', 'Si tu bloques, la note s’allume.'], ['eteint', 'Cette fois, les touches ne s’allument plus.'], ['debut-mes', 'Il ne reste que le début de chaque mesure.'], ['revient', 'Si tu bloques, la note revient.'],
  ['memoire', 'De mémoire : plus rien à l’écran.'], ['chauffe', 'On s’échauffe.'], ['avant', 'On avance dans le morceau.'], ['melange', 'On mélange : tu rejoues ce que tu connais, dans le désordre.'], ['plaisir', 'Pour finir, joue pour le plaisir.'], ['note-rien', 'Je ne note rien.'],
  ['commence', 'On commence.'], ['dabord', 'Écoute d’abord le passage.'], ['suis', 'Écoute et suis des yeux.'], ['arriver', 'Écoute où tu vas arriver.'], ['rien', 'Rien à jouer.'], ['chauffer', 'Un passage que tu connais, pour chauffer tes doigts.'],
  ['tot', 'On le commence tôt, pour lui laisser du temps.'], ['demain', 'On s’arrête là pour ce passage, on le reprendra demain.'], ['fatigue', 'Tu fatigues, c’est normal.'], ['aimes', 'On finit par ce que tu aimes.'], ['exo', 'Un petit exercice, fait pour toi.'],
  ['exo-saut', 'Regarde la touche d’arrivée avant de partir, puis pose la main sans te presser.'], ['exo-accord', 'Forme l’accord au-dessus des touches, puis laisse tomber tous les doigts ensemble.'], ['exo-paire', 'Pose les deux doigts d’un seul geste, comme une pince.'],
  ['exo-pouce', 'Glisse le pouce sous la main dès que le doigt d’avant a joué.'], ['exo-noire', 'Avance un peu la main vers le fond, les doigts presque à plat.'], ['exo-deux', 'Pose les deux mains sur leurs touches, respire, puis joue d’un seul coup.'],
  ['mieux', 'Mieux : tu cherches moins tes notes.'], ['derniere', 'Une dernière fois, puis on avance.'], ['lis', 'Lis déjà la note d’après pendant que tu joues.'], ['tres-bien', 'Très bien.'], ['sans-t', 'Encore une fois, sans les touches allumées.'], ['rallume', 'On rallume les touches.'],
  ['rejoue-p', 'Rejoue ce passage.'], ['reste-d', 'Encore une fois, pour que ça reste dans les doigts.'], ['rejoue0', 'Un passage rejoué.'],
  ['presque', 'Presque.'], ['remontre', 'Je te remontre un peu plus de partition.'], ['longues', 'Tiens bien les notes longues.'], ['cbien', 'C’est bien.'], ['progresse', 'Tu progresses.'], ['accelere', 'Tu accélères en route : garde la même allure du début à la fin.'],
  ['ralentis', 'Tu ralentis en route : garde la même allure du début à la fin.'], ['der-vite', 'Une dernière fois, un peu plus vite.'], ['rev-demain', 'Il reviendra demain.'], ['rev-plus', 'Il reviendra demain, avec un peu plus d’aide.'],
  ['rev-moins', 'Il reviendra demain, avec un peu moins d’aide.'], ['deja', 'Ce passage est déjà appris.'], ['comme-ca', 'Continue comme ça.'], ['fini', 'C’est fini pour aujourd’hui.'], ['nuit', 'Cette nuit, tes doigts retiennent tout seuls.'], ['appris1', 'Un passage appris.'],
  ['rejoue1', 'Un passage rejoué sans aide.'], ['rev-un', 'Un passage reviendra demain.'], ['en-cours', 'Le passage en cours avance, tu le reprendras demain.'], ['compte-ca', 'Tu as joué, c’est ce qui compte.'], ['assez', 'C’est assez pour aujourd’hui.'], ['assez-n', 'Tu as appris assez de nouveau pour aujourd’hui.'],
  ['reste', 'Le reste rentrera mieux demain, après une nuit.'], ['exo-fait', 'Exercice fait.'], ['deux-min', 'Deux minutes de temps en temps suffisent.'], ['meme-geste', 'Tu retrouveras le même geste dans tes morceaux.'], ['rejoue-le', 'Rejoue-le jusqu’à ne plus chercher tes notes.'],
  ['octave', 'C’est une octave.', /^Une octave/], ['ouvre', 'Ouvre la main avant de jouer : le pouce et le petit doigt tombent ensemble.'], ['couvre', 'La main gauche couvre la mélodie.'], ['chuchote', 'Joue-la beaucoup plus doucement, comme si elle chuchotait.'],
  ['autant', 'On entend la main gauche autant que la mélodie.'], ['chuchote-g', 'Joue la gauche plus doucement, comme si elle chuchotait.'], ['haut', 'Dans les accords, fais sortir la note du haut : c’est elle qui chante.'], ['penche', 'Penche un peu la main vers le petit doigt.'],
  ['force', 'Toutes les notes ont la même force.'], ['grandir', 'Laisse la mélodie grandir un peu quand elle monte, et s’adoucir quand elle redescend.'], ['lache', 'Tu lâches les touches trop tôt, et la mélodie est hachée.'], ['garde', 'Garde chaque doigt enfoncé jusqu’à la note suivante.'],
  ['pedale', 'La pédale reste enfoncée trop longtemps, et les notes se mélangent.'], ['releve', 'Relève-la quand la basse change, puis renfonce-la tout de suite.'], ['b-melodie', 'Cette fois, on entend bien la mélodie au-dessus de la main gauche.'],
  ['b-liees', 'Cette fois, les notes sont bien liées.'], ['b-pedale', 'Cette fois, la pédale est propre.'], ['plus-fort', 'La musique devient plus forte à partir d’ici.', /^La musique devient plus forte/], ['laisse-gr', 'Laisse-la grandir.'],
  ['plus-doux', 'La musique devient plus douce à partir d’ici.', /^La musique devient plus douce/], ['allege', 'Allège tes doigts.'], ['pouce-fort', 'Ton pouce appuie plus fort que les autres doigts.', /^Ton pouce tape plus fort/], ['leger', 'Pose-le plus légèrement, sans lancer la main.'],
  ['sort', 'Une note sort plus fort que ses voisines.', /sort plus fort que ses voisines$/], ['pouce-lourd', 'C’est le pouce, il est plus lourd que les autres doigts.'], ['r-dure', 'Une de ces notes doit durer plus longtemps que l’autre.', /dure .*longtemps que/],
  ['r-pareil', 'Tu les joues presque pareil.'], ['r-diff', 'La différence ne s’entend pas assez.'], ['r-autant', 'Ces deux notes durent autant l’une que l’autre.', /durent autant l’un que l’autre$/], ['r-attarde', 'Tu t’attardes sur la première.', /^Tu t’attardes sur/],
  ['r-trop-vite', 'Tu passes trop vite sur la première.', /^Tu passes trop vite sur/], ['r-tiens', 'Tiens cette note plus longtemps avant de jouer la suite.', /plus longtemps avant de jouer la suite$/], ['r-tard', 'La note suivante arrive trop tard.', /arrive trop tard$/],
];
const key = (t) => t.replace(/[\s.!?]+$/, '').replace(/^\s+/, '');
const EXACT = new Map(LINES.map(([id, text]) => [key(text), id]));
// les phrases à dire pour un texte affiché ; ce qui n'est pas enregistré (numéros, pourcentages) reste à lire
export function script(text) {
  return text.replace(/([.!?])\s+/g, '$1\n').split('\n').map(key).filter(Boolean).map((s) => EXACT.get(s) || LINES.find((l) => l[2]?.test(s))?.[0]).filter(Boolean);
}

// les phrases du cours : un fichier par phrase, dont le nom est tiré du texte, chargé seulement quand on ouvre la leçon
export function nameOf(text) { let h = 2166136261; for (const c of key(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return `l/${h.toString(36)}`; }
export function learn(texts) { for (const t of texts) if (!script(t).length) EXACT.set(key(t), nameOf(t)); }
export const knows = (text) => script(text).length === text.replace(/([.!?])\s+/g, '$1\n').split('\n').map(key).filter(Boolean).length;

let piano = null, until = 0, turn = 0, playing = [];
// les fichiers restent compressés en mémoire ; seules les phrases dites récemment sont prêtes à jouer
const files = new Map(), clips = new Map();
function file(id) {
  if (!files.has(id)) files.set(id, fetch(`assets/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(id); return r.arrayBuffer(); }).catch(() => { files.delete(id); return null; }));
  return files.get(id);
}
function clip(id) {
  const old = clips.get(id);
  if (old) { clips.delete(id); clips.set(id, old); return old; }
  // un son arrêté ne répond plus : on ne l'attend pas, la phrase se préparera la prochaine fois
  const c = file(id).then((a) => a && new Promise((ok, no) => { piano.ctx.decodeAudioData(a.slice(0), ok, no); setTimeout(no, 4000); })).catch(() => null).then((b) => { if (!b) clips.delete(id); return b; });
  clips.set(id, c);
  if (clips.size > 30) clips.delete(clips.keys().next().value);
  return c;
}
export function attach(p) { piano = p; }
// à l'avance, pour que la voix parle tout de suite
export async function prepare() { for (const [id] of LINES) await file(id); }
export async function preload(texts) { for (const id of new Set(texts.filter(Boolean).flatMap(script))) await file(id); }
export async function speak(text) {
  quiet();
  const ids = script(text), mine = turn;
  if (!ids.length || !piano) return;
  until = performance.now() + 2500; // le temps de charger, au plus
  if (piano.ctx?.state !== 'running') await Promise.race([piano.start(), new Promise((r) => setTimeout(r, 800))]);
  const all = (await Promise.all(ids.map(clip))).filter(Boolean);
  if (mine !== turn) return;
  if (!all.length || piano.ctx.state !== 'running') { until = 0; return; }
  let at = piano.ctx.currentTime + 0.05;
  for (const b of all) {
    const src = piano.ctx.createBufferSource(), g = piano.ctx.createGain();
    src.buffer = b; g.gain.value = 0.9; src.connect(g).connect(piano.lim); src.start(at);
    playing.push(src); at += b.duration + 0.12;
  }
  until = performance.now() + (at - piano.ctx.currentTime) * 1000 + 150;
}
export function quiet() { until = 0; turn++; for (const s of playing) { try { s.stop(); } catch { /* déjà finie */ } } playing = []; }
export const speaking = () => until > performance.now();
