# Lexo Piano

Application web gratuite pour travailler le piano avec ses propres partitions.

- **Choisir** parmi 74 morceaux célèbres, libres de droits ou sous licence libre, du débutant à l'avancé : classique, airs connus, musiques de TikTok, de films et de jeux, chacun avec sa pochette
- **Débuter de zéro** : un cours de 26 petites leçons, du premier Do au premier vrai morceau. Trouver les touches, compter, lire les deux clés, jouer à deux mains, faire des accords. L'application parle, montre, écoute, et attend chaque note ; le piano de l'application accompagne les mélodies
- **Importer** un fichier MIDI (`.mid`) ou MusicXML (`.musicxml`, `.mxl`)
- **Scanner sa partition**, en photo ou en PDF : elle est lue sur l'appareil, n'en sort pas, et n'est visible que par la personne qui l'a scannée
- **Trouver un morceau** : où acheter le fichier d'une chanson récente. Un fichier d'orchestre est réduit à sa partie de piano, ou à la mélodie et la basse (`js/tracks.js`)
- **Regarder et écouter** chaque morceau en entier : notes lumineuses qui tombent sur le clavier, partition au-dessus
- **Être guidé** : le morceau est découpé en phrases d'une quinzaine de secondes. Chaque main, puis les rendez-vous des deux mains, puis une main avec l'essentiel de l'autre, puis les deux, sans vitesse, jusqu'à ce que les notes viennent sans les chercher. Les notes avancent ensuite à la vitesse de la personne, un peu plus vite à chaque fois, mais s'arrêtent toujours pour l'attendre. Un passage qui ne passe pas est laissé de côté et revient après le suivant. Une note jouée en avance compte
- **Une séance d'un quart d'heure** : on s'échauffe sur ce qui bloquait la veille, on apprend un peu de nouveau, on mélange ce qu'on connaît, on finit par du plaisir. L'application dit quoi faire et quand s'arrêter. Trois allures (tranquille, normale, soutenue) règlent la quantité de nouveau par jour
- **Retenir** : un passage appris revient le lendemain, puis de plus en plus tard, avec tout affiché
- **Jouer sans l'aide de l'écran** (en option, éteinte au départ : pour les profs, ou pour apprendre par cœur) : les touches ne s'allument plus, puis il reste la partition seule, puis le début de chaque mesure, puis plus rien. Si on bloque, l'aide revient sur cette note seulement. Un passage compte comme su quand il est joué sans aide, puis encore le lendemain
- **Le rythme, sans jamais presser** : on tape d'abord un rythme difficile sur une seule touche. L'application compare ensuite les durées jouées et celles de la partition, à la vitesse de la personne, et fait entendre les deux
- **Jouer beau** (au câble) : la force de chaque note, les touches lâchées trop tôt, la pédale. Un seul conseil à la fois
- **Un prof qui apprend à connaître la personne** : ce qui accroche dans tous ses morceaux (sauts, accords, pouce, touches noires, deux mains) devient un exercice de deux minutes, et il propose un morceau un peu plus dur que ce qu'elle sait déjà jouer
- **Garder les mains sur le piano** : une voix donne les consignes et les exercices s'enchaînent sans toucher l'écran
- **Parler à son prof** : il dit où ça accroche, pourquoi, et lance l'exercice. On lui demande aussi un morceau, un conseil, un réglage ou le sens d'un mot. Tout est calculé sur l'appareil ; dans la version Claude, les questions libres vont à Claude, avec l'accord de la personne
- **Lire le nom et le doigt** dans chaque note à jouer. 26 morceaux reprennent les doigtés imprimés de leur édition ; les autres sont calculés
- **Retenir** : chaque passage appris revient le lendemain, puis après 3, 7, 14, 30 et 60 jours (trois révisions par jour au plus). Tous les quatre passages, on les joue d'un trait avant le morceau entier
- **Voir ses progrès** : une case se remplit par passage appris
- **Jouer librement** : vitesse, mains séparées, boucle, trois versions (facile, moyenne, complète)
- Écoute du piano **au micro** (iPad, piano acoustique), sur l'appareil, sans rien envoyer : une petite oreille entraînée sur de vrais pianos, avec la télé, des voix ou l'eau qui coule autour, ou **par câble MIDI** : Chrome ou Edge sur ordinateur et Android ; sur iPad et iPhone, Safari ne le permet pas, il faut ouvrir le site dans un navigateur MIDI comme [MIDIWeb Browser](https://apps.apple.com/app/midiweb-browser/id6757226617)

Les partitions et les progrès restent sur l'appareil (ou dans l'espace privé de la personne quand la page est ouverte sur claude.ai).
Ce dépôt est public : n'y ajoutez pas de partitions achetées.

## Installer sur iPad ou téléphone

Une fois le site servi en `https` (par exemple GitHub Pages : Settings, Pages, branche principale, dossier `/`), ouvrir l'adresse dans Safari ou Chrome puis « Sur l'écran d'accueil ». L'application s'ouvre en plein écran et marche sans internet. « À moi » permet de créer et de reprendre une sauvegarde.

## Lancer

Aucune compilation. `npm start`, ou n'importe quel serveur de fichiers statiques. Le micro demande `https` ou `localhost`.
`npm test` lance les tests (Node 22 ou plus).

## Code

| Fichier | Rôle |
| --- | --- |
| `js/midi-file.js`, `js/musicxml.js` | lecture des partitions |
| `js/song.js` | mains (croisements compris), mesures, tempo, niveaux |
| `js/scan-pages.js`, `js/scan-worker.js`, `js/scan-eye.js`, `js/scan.js`, `assets/scan` | la partition scannée : ouvrir les photos et les PDF, redresser la page, reconnaître les signes, en faire des mesures et des notes |
| `js/ear.js`, `js/ear-worker.js`, `assets/ear.bin` | l'oreille du micro : un petit réseau de neurones (23 000 poids) qui dit, toutes les 20 ms, quelles touches viennent d'être frappées. Il s'accorde tout seul aux pianos un peu faux |
| `js/listen.js` | ce que l'application décide de ce que l'oreille entend : une frappe par note, pas de note inventée |
| `js/inputs.js` | le câble MIDI et le micro |
| `js/dsp.js` | l'ancienne reconnaissance, gardée pour les appareils trop lents |
| `tools/ear` | l'entraînement de l'oreille : préparation des sons, réseau, mesures |
| `js/engine.js` | modes de jeu et score |
| `js/lessons.js`, `js/course.js`, `js/lesson.js`, `js/lesson-art.js` | le cours pour débuter : son contenu, ses règles (tout testé), son écran, ses dessins |
| `js/prof.js` | le prof : explications, compréhension des messages |
| `js/chat.js` | la discussion à l'écran |
| `js/coach.js` | découpage en passages et fragments, étapes, répétitions (`Drill`), aides qui s'effacent, révisions |
| `js/session.js` | la séance d'un quart d'heure |
| `js/rhythm.js` | durées jouées comparées à celles de la partition |
| `js/beauty.js` | nuances, notes lâchées trop tôt, pédale |
| `js/profile.js`, `js/gym.js` | ce qui accroche d'un morceau à l'autre, et les exercices faits pour ça |
| `js/level.js` | difficulté d'un morceau, de 0 à 100 : mesurée sur les notes, puis corrigée par le niveau que lui donnent les profs (`tools/pieces.txt`) |
| `js/fingers.js` | doigtés proposés : règles d'école dont l'importance est réglée sur 22 800 doigtés imprimés par `tools/train-fingers.mjs` |
| `js/catalog.js`, `assets/pieces`, `assets/covers`, `assets/scenes` | bibliothèque fournie, pochettes et peintures |
| `js/cover.js` | pochettes |
| `tools/build.mjs` | fabrique la bibliothèque à partir de fichiers MIDI. `tools/pieces.txt` : titres et tempos ; `tools/arrange.mjs`, `tools/hits.mjs`, `tools/folk.mjs`, `tools/notes` : arrangements ; `tools/hands.txt` : mains relues morceau par morceau ; `tools/fingers.txt` : doigtés d'usage de thèmes connus |
| `js/store.js` | sauvegarde |
| `js/view.js` | portée, touches qui tombent, clavier |
| `js/voice.js` | la voix qui guide : phrases enregistrées par `tools/voice.mjs` |
| `js/app.js` | interface |

## Crédits

- Sons : Salamander Grand Piano V3, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), convertis en MP3 et raccourcis
- Oreille du micro : entraînée avec Salamander Grand Piano et [YDP Grand Piano](https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html) (FreePats, Zenph Studios), CC BY 3.0 ; [Upright Piano KW](https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html) (FreePats), CC0 ; [notes de piano de l'université de l'Iowa](https://theremin.music.uiowa.edu/MISpiano.html) ; bruits de [FSD50K](https://zenodo.org/records/4060432), extraits CC0 et CC BY seulement ; voix de [Multilingual LibriSpeech](https://www.openslr.org/94/), CC BY 4.0 ; acoustique de pièces de [RIRS Noises](https://www.openslr.org/28/), Apache 2.0. Vérifiée avec un piano qu'elle n'a jamais entendu : K18 Upright Piano, Rudi Fiasco, CC BY 4.0. Aucun de ces enregistrements n'est dans l'application
- Lecture des partitions scannées : réseau « copista-2m » de [KobiMusic](https://kobi.music) et [PDF.js](https://mozilla.github.io/pdf.js/) de Mozilla, licence Apache 2.0 (`assets/scan/NOTICE.txt`)
- Polices : Bravura (Steinberg, réduite aux signes utilisés), Gabarito, Figtree et Bodoni Moda, [SIL Open Font License 1.1](https://openfontlicense.org)
- Voix : [Piper](https://github.com/OHF-Voice/piper1-gpl), voix `fr_FR-siwis-medium`, corpus [SIWIS](https://datashare.is.ed.ac.uk/handle/10283/2353), CC BY 4.0
- Partitions : [Mutopia Project](https://www.mutopiaproject.org), converties au format de l'application. Le graveur et la licence de chacune sont dans `js/catalog.js` et sur la page d'accueil. Les partitions sous CC BY-SA restent sous cette licence dans `assets/pieces`.
- La Campanella : saisie CC0 de [PDMX](https://github.com/pnlong/PDMX) (MuseScore), comparée à deux autres saisies CC0 et corrigée
- L'hiver de Vivaldi (cordes) : réduit pour piano dans `tools/arrange.mjs` à partir de l'édition Mutopia, CC BY-SA 3.0. Carol of the Bells : arrangement libre écrit pour l'application, dans le même fichier
- « Monkeys Spinning Monkeys », « Sneaky Snitch » et « Fluffing a Duck » : Kevin MacLeod ([incompetech.com](https://incompetech.com)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptées ici pour deux mains : transcriptions CC0 du jeu de données [PDMX](https://github.com/pnlong/PDMX) (MuseScore) corrigées d'après les enregistrements, et arrangement de Kaesi Green pour la troisième
- Rhapsody in Blue (le grand thème) : partition de Gershwin de 1924, domaine public, saisie CC0 de PDMX, accords trop larges répartis entre les mains. La Cumparsita : arrangement de Pablo Moro, CC0, même source
- Wellerman, Ievan Polkka, Drunken Sailor, The Skye Boat Song, House of the Rising Sun et Le Lac des cygnes : airs traditionnels ou du domaine public, arrangements écrits pour l'application
- Canon de Pachelbel (trois violons et basse) : réduit pour piano dans `tools/arrange.mjs`, édition Mutopia de Michael Fischer v. Mollard, CC BY 4.0
- Lacrimosa de Mozart : arrangement d'après la réduction pour chœur et piano d'Oliver Ditson & Co. (Boston, XIXe siècle, domaine public, Internet Archive), dans `tools/arrange.mjs`
- Airs traditionnels, Jingle Bells (Pierpont) et French cancan (Offenbach) : arrangements écrits pour l'application (`tools/folk.mjs`, `tools/hits.mjs`)
- Pochettes : peintures du domaine public, [Art Institute of Chicago](https://www.artic.edu)
