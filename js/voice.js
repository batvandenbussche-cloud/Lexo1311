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
  ['laisse', 'On laisse ce passage pour l’instant, on y reviendra.', /^On laisse le passage/], ['suivant', 'On passe au suivant.', /^Voici le passage/], ['retente', 'On retente un passage laissé de côté.', /^On (retente|revient)/],
  ['revision', 'La révision est faite.', /^Révision faite$/], ['appris', 'Ce passage est appris !', /^Passage appris$/], ['vu', 'Tu as vu tout le morceau.'], ['joue-tout', 'Joue-le en entier.'], ['tient', 'Ce passage tient bien.'], ['ensemble', 'Ces passages tiennent ensemble.'], ['vient', 'Ça vient.'],
  ['saut', 'C’est un grand saut.', /^Grand saut/], ['regarde', 'Regarde la touche d’arrivée avant de partir.'], ['accord', 'C’est un accord.', /^Accord de/], ['prepare', 'Prépare ta main au-dessus des touches, puis pose tous les doigts ensemble.'],
  ['pouce', 'C’est le passage du pouce.', /^Passage du pouce/], ['glisse', 'Glisse le pouce sous la main avant d’en avoir besoin.'], ['dessus', 'Un doigt passe par-dessus le pouce.', /^Un doigt passe/], ['pivote', 'Garde le pouce posé pendant que la main pivote.'],
  ['paire', 'Deux notes ensemble.', /^Deux notes ensemble/], ['geste', 'Pose les deux doigts d’un seul geste.'], ['noire', 'Il faut aller chercher une touche noire.', /^Il faut aller chercher/], ['fond', 'Avance un peu la main vers le fond du clavier.'], ['meme', 'Prends toujours le même doigt ici.', /^Prends le .* toujours le même$/],
  ['serre', 'Les notes sont très rapprochées.'], ['egales', 'Joue-les lentement, bien égales : la vitesse viendra seule.'], ['decale', 'Les deux mains ne jouent pas en même temps ici.'], ['compte', 'Compte à voix haute et repère quelle main joue la première.'],
  ['tombent', 'Les deux mains tombent ensemble ici.'], ['pose', 'Pose les deux mains sur leurs touches avant de jouer.'], ['seules', 'Les notes ne viennent pas encore toutes seules.'], ['nom', 'Dis leur nom à voix haute en les jouant.'], ['large', 'Maintenant, avec un peu d’avant et d’après.'],
  ['debranche', 'Ton piano s’est débranché.'], ['cable', 'Rebranche le câble, puis touche le bouton rond.'], ['guide', 'Je te guide à voix haute.'],
];
const key = (t) => t.replace(/[\s.!?]+$/, '').replace(/^\s+/, '');
const EXACT = new Map(LINES.map(([id, text]) => [key(text), id]));
// les phrases à dire pour un texte affiché ; ce qui n'est pas enregistré (numéros, pourcentages) reste à lire
export function script(text) {
  return text.split(/(?<=[.!?])\s+/).map(key).filter(Boolean).map((s) => EXACT.get(s) || LINES.find((l) => l[2]?.test(s))?.[0]).filter(Boolean);
}

let piano = null, until = 0, turn = 0, playing = [];
const clips = new Map();
function clip(id) {
  if (!clips.has(id)) clips.set(id, fetch(`assets/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(id); return r.arrayBuffer(); }).then((a) => new Promise((ok, no) => { piano.ctx.decodeAudioData(a, ok, no); })).catch(() => { clips.delete(id); return null; }));
  return clips.get(id);
}
export function attach(p) { piano = p; }
// à l'avance, pour que la voix parle tout de suite
export function prepare() { if (piano?.ctx) for (const [id] of LINES) clip(id); }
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
