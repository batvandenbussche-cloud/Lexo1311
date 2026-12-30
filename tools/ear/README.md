# L'oreille du micro

Tout se lance depuis `tools/ear`. Les enregistrements (liste et licences dans le README principal) vont dans `dl/` et ne sont jamais dans le dépôt. Python : `numpy scipy torch pyarrow soundfile`.

| Commande | Ce qu'elle fait |
| --- | --- |
| `python code/sons.py …` | prépare les sons dans `data/` |
| `python code/train.py <minutes> <fils> <générateurs> run/a.pt` | premier entraînement |
| `python code/train2.py <minutes> <fils> <générateurs> run/c.pt run/a.pt` | suite, à partir de poids existants (`LR`, `BF`) |
| `python code/export.py run/c.pt ../../assets/ear.bin` | écrit les poids pour l'application |
| `python code/epreuve.py`, `code/proba.py`, puis `node js/epreuve.mjs`, `node js/bilan.mjs` | mesure sur un piano jamais entendu, avec du bruit |
| `python code/vie.py`, puis `node js/vie.mjs`, `node js/vie-bilan.mjs` | une personne simulée joue avec l'application et rejoue quand rien ne se passe |
| `python code/parite.py`, puis `node js/parite.mjs` | vérifie que l'application calcule comme l'entraînement |
