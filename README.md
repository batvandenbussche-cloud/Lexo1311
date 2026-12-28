# Lexo Piano

Application web gratuite pour travailler le piano avec ses propres partitions.

- **Importer** un fichier MIDI (`.mid`) ou MusicXML (`.musicxml`, `.mxl`)
- **Écouter**, **Attends-moi** (l'application attend la bonne note) et **En rythme** (note le jeu à la fin)
- Mains séparées, vitesse, boucle, métronome, trois niveaux de difficulté
- Écoute du piano **au micro** (iPad, piano acoustique) ou **en MIDI** (Chrome ou Edge)

Les partitions et les progrès restent sur l'appareil. Rien n'est envoyé sur un serveur.
Ce dépôt est public : n'y ajoutez pas de partitions achetées.

## Lancer

Aucune compilation. `npm start`, ou n'importe quel serveur de fichiers statiques. Le micro demande `https` ou `localhost`.
`npm test` lance les tests (Node 22 ou plus).

## Code

| Fichier | Rôle |
| --- | --- |
| `js/midi-file.js`, `js/musicxml.js` | lecture des partitions |
| `js/song.js` | mains, mesures, tempo, niveaux |
| `js/dsp.js` | reconnaissance des notes au micro |
| `js/engine.js` | modes de jeu et score |
| `js/view.js` | portée, touches qui tombent, clavier |
| `js/app.js` | interface |

## Crédits

- Sons : Salamander Grand Piano V3, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), convertis en MP3 et raccourcis
- Polices : Bravura (Steinberg, réduite aux signes utilisés) et Figtree, [SIL Open Font License 1.1](https://openfontlicense.org)
