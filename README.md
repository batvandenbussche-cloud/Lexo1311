# Lexo Piano

Application web gratuite pour travailler le piano avec ses propres partitions.

- **Importer** un fichier MIDI (`.mid`) ou MusicXML (`.musicxml`, `.mxl`)
- **Regarder et écouter** chaque morceau en entier : notes lumineuses qui tombent sur le clavier, partition au-dessus
- **Être guidé** : le morceau est découpé en passages (écouter, main droite, main gauche, deux mains, en rythme, enchaîner), les répétitions sont repérées
- **Voir ses progrès** : la mélodie dessine un paysage qui se colore, une maison s'allume par passage appris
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
| `js/song.js` | mains, mesures, tempo, niveaux |
| `js/dsp.js` | reconnaissance des notes au micro |
| `js/engine.js` | modes de jeu et score |
| `js/coach.js` | découpage en passages, étapes, révisions |
| `js/landscape.js` | paysage du morceau |
| `js/store.js` | sauvegarde |
| `js/view.js` | portée, touches qui tombent, clavier |
| `js/app.js` | interface |

## Crédits

- Sons : Salamander Grand Piano V3, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), convertis en MP3 et raccourcis
- Polices : Bravura (Steinberg, réduite aux signes utilisés), Gabarito et Figtree, [SIL Open Font License 1.1](https://openfontlicense.org)
