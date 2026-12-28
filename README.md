# Lexo Piano

Application web gratuite pour travailler le piano avec ses propres partitions.

- **Choisir** parmi 64 morceaux libres de droits, du débutant à l'avancé, chacun avec sa pochette
- **Importer** un fichier MIDI (`.mid`) ou MusicXML (`.musicxml`, `.mxl`)
- **Regarder et écouter** chaque morceau en entier : notes lumineuses qui tombent sur le clavier, partition au-dessus
- **Être guidé** : le morceau est découpé en passages (écouter, main droite, main gauche, deux mains, en rythme, enchaîner), les répétitions sont repérées
- **Voir ses progrès** : une case se remplit par passage appris
- **Jouer librement** : vitesse, mains séparées, boucle, trois versions (facile, moyenne, complète)
- Écoute du piano **au micro** (iPad, piano acoustique) ou **en MIDI** (Chrome ou Edge)

Les partitions et les progrès restent sur l'appareil (ou dans l'espace privé de la personne quand la page est ouverte sur claude.ai).
Ce dépôt est public : n'y ajoutez pas de partitions achetées.

## Lancer

Aucune compilation. `npm start`, ou n'importe quel serveur de fichiers statiques. Le micro demande `https` ou `localhost`.
`npm test` lance les tests (Node 22 ou plus).

## Code

| Fichier | Rôle |
| --- | --- |
| `js/midi-file.js`, `js/musicxml.js` | lecture des partitions |
| `js/song.js` | mains (croisements compris), mesures, tempo, niveaux |
| `js/dsp.js` | reconnaissance des notes au micro |
| `js/engine.js` | modes de jeu et score |
| `js/coach.js` | découpage en passages, étapes, révisions |
| `js/catalog.js`, `assets/pieces`, `assets/covers` | bibliothèque fournie |
| `js/cover.js` | pochettes |
| `tools/build.mjs` | fabrique la bibliothèque à partir de fichiers MIDI |
| `js/store.js` | sauvegarde |
| `js/view.js` | portée, touches qui tombent, clavier |
| `js/app.js` | interface |

## Crédits

- Sons : Salamander Grand Piano V3, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), convertis en MP3 et raccourcis
- Polices : Bravura (Steinberg, réduite aux signes utilisés), Gabarito et Figtree, [SIL Open Font License 1.1](https://openfontlicense.org)
- Partitions : [Mutopia Project](https://www.mutopiaproject.org), converties au format de l'application. Le graveur et la licence de chacune sont dans `js/catalog.js` et sur la page d'accueil. Les partitions sous CC BY-SA restent sous cette licence dans `assets/pieces`.
- Airs traditionnels : arrangements écrits pour l'application (`tools/folk.mjs`)
- Pochettes : peintures du domaine public, [Art Institute of Chicago](https://www.artic.edu)
