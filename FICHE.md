---
id: 2026-11-28-calculette-eau-froide    # AAAA-MM-JJ-slug, écrit une fois, jamais modifié (même si le dossier bouge)
nom: Calculette Eau froide
type: application
statut: en_cours
pitch: Débits, diamètres et pertes de charge d'eau froide : bâtiment (CVC) et réseau enterré avec surpresseur (VRD).
cree: 2026-11-28
maj: 2026-12-14
tags: [plomberie, vrd, eau-froide, calculette, dtu-60.11, surpresseur]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette ECS et Bouclage)
lancer: double-clic sur start.bat (serveur local, port 8765) ou ouvrir cvc.html, vrd.html ; pour le panneau navigateur, serveur local de .claude/launch.json
site: https://mamalric.github.io/calculette-eau-froide/
depot: https://github.com/mamalric/calculette-eau-froide
---

# Calculette Eau froide

## Objectif
Donner aux équipes CVC et VRD de B27 une calculette web, publiée sur le Hub B27 dans la même veine que la Calculette ECS et Bouclage, pour dimensionner l'eau froide et en tirer une note de calcul imprimable. Côté CVC (plomberie, dans le bâtiment) : débits par appareil, simultanéité, diamètres, vitesses et pression au point le plus défavorisé. Côté VRD (hors bâtiment) : diamètres des canalisations enterrées du branchement aux bâtiments, et pertes de charge du réseau pour fixer la hauteur manométrique du surpresseur.

## État actuel
Carte validée le 2026-11-28 (version 4). Deux calculettes distinctes (CVC et VRD), deux tuiles du Hub, chacune sous la responsabilité de son chargé d'affaires ; le CVC transmet son débit de pointe au VRD. Saisie graphique sur un synoptique interactif, le même composant pour le CVC et pour le tracé VRD. La calculette CVC est codée (`cvc.html`, `src/dtu6011.js`, `src/synoptique.js`, `src/cvc.js`, 13 tests dans `tests/test_dtu6011.js`) et vérifiée dans le navigateur : synoptique par niveaux, méthodes générale et simplifiée du NF DTU 60.11 P1-1, pressions, alertes, débit de pointe à copier pour le VRD, enregistrement en fichier et dans le navigateur. La calculette VRD est codée (`vrd.html`, `src/en805.js`, `src/vrd.js`, 9 tests dans `tests/test_en805.js`) et vérifiée dans le navigateur : bâtiments posés sur le même synoptique, vu du dessus depuis le 2026-12-02 (sans niveaux ni échelle, cotes affichées, 5 tests dans `tests/test_synoptique.js`), avec leur débit de pointe et la pression requise, diamètres (PEHD, fonte), pertes de charge par Colebrook, surpresseur (surpression, raccordement direct ou réservoir, nombre de pompes). Chaque calculette produit sa note de calcul à la charte B27 (`src/note_b27.js`, charte reprise dans `src/charte_b27.js` par `tests/generer_charte.py`), ouverte dans un nouvel onglet et enregistrée en PDF par l'impression du navigateur. Côté CVC, plusieurs compteurs (un par point de livraison) et plusieurs bâtiments par compteur, appareils seuls, niveaux qu'on agrandit sur le synoptique, matériaux en vignettes, contrôle des 3 m aux points de puisage, et des libellés qui suivent le type de bâtiment. Le moteur CVC a été audité contre le NF DTU 60.11 P1-1 le 2026-11-29, sans valeur fausse, et un stress test (`tests/stress.js`, 10 000 réseaux recalculés indépendamment) ne trouve aucun écart. Depuis le 2026-11-29, les deux calculettes sont pilotables par une IA, prototype de la convention commune des calculettes B27 (`docs/pilotage-ia.md`) : `window.B27` et outils WebMCP dans les pages, `llms.txt` et `b27-outil.json` à la racine du site, serveur MCP local `src/mcp_serveur.js`, 11 tests dans `tests/test_ia.js`. Depuis le 2026-12-05, la disposition automatique par niveaux de la page CVC (réseau reçu sans coordonnées) ne superpose plus ni tuiles, ni colonnes, ni étiquettes, ni tronçons (trait commun en chaîne de coudes de longueur nulle), y compris quand une branche revient sur un niveau déjà occupé, correction commune avec la Calculette ECS et Bouclage (7 tests de plus dans `tests/test_synoptique.js`) ; seule limite, propre à ce style de dessin : un nœud dont deux branches montent au-dessus de son niveau et descendent en dessous. Reste à faire valider par Marius.

## Prochaine étape
Valider la convention de pilotage par une IA et la carte version 5, puis l'étendre aux autres calculettes B27. Faire essayer les deux calculettes à Marius et au collègue VRD sur une vraie affaire et corriger. Trouver une source pour les épaisseurs des tubes PEHD (NF EN 12201-2, absente de Batipédia) ; le volume du réservoir reste au fabricant. À la publication, la calculette CVC remplit la carte déjà réservée "Dimensionnement Eau froide sanitaire" du Hub (id `dimensionnement-eau-froide-sanitaire`, à vérifier dans `catalogue.js`) au lieu d'en créer une ; la calculette VRD ajoute une carte dans la catégorie `vrd`. Faire relire les deux notes de calcul par Marius.

## Utilisation
En local : double-clic sur `start.bat`, qui sert le dossier sur http://localhost:8765 et ouvre l'accueil. L'accueil `index.html` ne sert qu'en local : en ligne, chaque calculette a sa propre tuile du Hub B27 (`cvc.html` en plomberie, `vrd.html` en VRD), publiées sur GitHub Pages sous `mamalric`.
