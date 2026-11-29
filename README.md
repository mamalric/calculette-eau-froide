# Calculettes Eau froide

Deux calculettes web autonomes, sans serveur ni build :

- `cvc.html` : distribution intérieure d'eau froide selon le NF DTU 60.11 P1-1 (débits, diamètres, pressions), saisie sur un synoptique ; elle donne le débit de pointe transmis au VRD.
- `vrd.html` : réseau enterré et surpresseur selon la NF EN 805 et la NF EN 806-2.

Chacune produit sa note de calcul à la charte B27. Tests : `node tests/test_dtu6011.js`, `node tests/test_en805.js` et `node tests/test_ia.js`. Pilotage par une IA : `llms.txt` et `docs/pilotage-ia.md`. La fiche du projet est `FICHE.md`.
