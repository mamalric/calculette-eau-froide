# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-11-28 (numéros de page du sommaire)
- Le navigateur ne sait pas renvoyer la page d'un titre (pas de target-counter dans Chrome ni Edge) : la note calcule elle-même sa pagination à l'ouverture (`paginer` dans `src/note_b27.js`, recopiée dans la note). Elle refait la mise en page imprimée dans un bloc caché de 180 mm de large, découpe en pages de 247 mm (A4 moins les marges de la charte), respecte les sauts imposés, les blocs insécables, les lignes de tableau avec en-tête répété, et garde chaque titre avec le début de ce qui le suit (tout le bloc s'il est insécable, la première puce d'une liste).
- Contrôlé contre le PDF imprimé par Edge : note CVC 11 titres sur 11, note VRD 12 sur 12, note CVC de 12 pages (43 logements, tableaux sur plusieurs pages) 12 sur 12. Deux règles corrigées en route (titre suivi d'une figure, titre suivi d'une liste). Exemples régénérés dans `docs/exemples`.
- Limite : le calcul suppose l'impression au format A4 à 100 %, marges par défaut ; une mise à l'échelle dans la fenêtre d'impression décalerait les numéros.

## 2026-11-28 (notes de calcul)
- Note de calcul à la charte B27 dans les deux calculettes : reprise en JavaScript du générateur commun des notes de calcul fluides (page de garde, suivi des révisions et sommaire sur deux pages, titres noirs à filet vert, tableaux, chiffres clés, encadrés, en-têtes et pieds de page). La charte et les logos sont copiés tels quels dans `src/charte_b27.js` par `tests/generer_charte.py`, à relancer si la charte commune change.
- Bloc "Note de calcul" dans chaque page : renseignements de l'affaire (opération, lieu, phase, numéro de NDC, MOA, architecte, établi, vérifié, date, indice 0 par défaut) enregistrés avec le réseau, bouton qui ouvre la note dans un nouvel onglet (en fichier HTML si le navigateur bloque l'onglet) ; PDF par Ctrl + P.
- Note CVC : objet et chiffres clés, texte de référence, données, niveaux, méthode (générale ou simplifiée), hypothèses, appareils raccordés, synoptique, tronçons, pressions, points d'attention, débit de pointe retenu pour le VRD. Note VRD : objet, textes, données, bâtiments livrés, méthode, hypothèses (épaisseurs PEHD et fonte à confirmer), synoptique, tronçons, pressions livrées, surpresseur et point de fonctionnement retenu.
- Différence avec le générateur commun : pas de numéros de page au sommaire (le navigateur ne les connaît pas avant l'impression). Rien d'interne dans la note : le mot "outil" des hypothèses devient "le calcul".
- Vérifié : les deux notes des exemples imprimées en PDF par Edge (7 pages chacune), pages regardées, aucun mot interne ni caractère banni ; corrigés en cours de route l'en-tête quand le lieu est vide et le cadrage du synoptique.
- Reste à faire : relecture des notes par Marius ; essai sur une affaire réelle ; épaisseurs PEHD.

## 2026-11-28 (réservoir du surpresseur et doublons)
- Recherche d'une méthode pour le volume du réservoir du surpresseur : rien dans la bibliothèque (NF EN 805 § 7.3.1 et 7.7, GA P41-009 § 8.3.1, NF EN 806-2 § 15, NF DTU 60.1 P1-1-1 § 6.3.1, qui ne donnent que des critères qualitatifs ou renvoient à l'EN 1508 pour les réservoirs de réseau), ni sur Batipédia (recherches surpresseur réservoir, surpresseur eau potable, réservoir hydropneumatique, groupe de surpression). Rien téléchargé. Décision : volume au fabricant, l'outil le dit.
- À la demande de Marius, contrôle des doublons avec les outils existants : aucun autre projet ne traite l'eau froide ni le surpresseur. Le Hub a déjà une carte réservée "Dimensionnement Eau froide sanitaire" (catégorie plomberie, à venir, sans lien) : la calculette CVC la reprendra à la publication. Côté VRD, le Hub n'a que les chaussées et la gestion des eaux pluviales : la calculette VRD y ajoutera une carte.

## 2026-11-28 (calculette VRD)
- Textes lus : NF EN 805 (février 2025) § 7.3.1 à 7.3.4, 7.8, annexes A.8 à A.10 et A.21, formules 1 à 4 du § 7.3.2 lues dans le PDF (Colebrook avec 3,71) ; NF EN 806-2 (novembre 2005) § 15 (surpression, § 15.3.4 détermination, § 15.3.5.2 raccordement direct sans réservoir : 0,15 m/s par démarrage de pompe et 0,5 m/s à l'arrêt de toutes les pompes, § 15.3.5.3 raccordement indirect) ; viscosité 1,31 x 10^-6 m²/s reprise du NF DTU 60.11 P3.
- Téléchargée depuis Batipédia et rangée dans la bibliothèque : NF EN 545 (décembre 2010, fonte ductile), tableaux 9 et 16 relevés. NF EN 12201-2 (janvier 2024, PEHD) : fiche présente mais pas de PDF (erreur 404) ; diamètres intérieurs PEHD estimés avec une épaisseur DE / SDR, signalé dans l'outil comme non vérifié.
- Moteur `src/en805.js` (7 tests Node, tous passés) et page `vrd.html` avec `src/vrd.js`, sur le même synoptique que le CVC (un seul niveau, cote saisie par élément). Bâtiments avec débit de pointe transmis par le CVC et pression requise ; débit d'un tronçon = somme des bâtiments en aval (débit imposé possible) ; diamètre choisi à la vitesse fixée (1,5 m/s par défaut) ; alertes sous 0,5 m/s, au-delà de 2,0 et de 3,5 m/s (A.10) ; surpresseur au branchement ou sur un nœud.
- Correction en cours de route : le critère de 0,15 m/s par pompe ne vaut que sans réservoir à l'aspiration, donc seulement quand l'arrêt de toutes les pompes reste sous 0,5 m/s ; sinon l'outil dit qu'un réservoir est nécessaire et ne fixe pas de nombre de pompes.
- Volume du réservoir non calculé : aucun texte lu ne le fixe. Question ajoutée à la carte.
- Mise en page corrigée sur écran étroit (débordement horizontal des deux pages).
- Vérifié dans le navigateur : exemple à trois bâtiments, ajout d'un bâtiment à la souris, saisie de son débit, recalcul du surpresseur. Tuiles VRD de la carte passées en cours.
- Reste à faire : essai par Marius et le collègue VRD ; source pour le volume du réservoir et pour les épaisseurs PEHD ; note de calcul à la charte B27.

## 2026-11-28 (calculette CVC)
- Tableaux du NF DTU 60.11 P1-1 (août 2013) relevés dans le PDF de la bibliothèque, page par page : tableau 1 (débits et diamètres minimaux), tableau 2 et figure 1 (installations individuelles, courbe relevée point par point), § 3.2.1.3 (perte de charge eau froide j = 6 V^1,848 / D^1,279), § 3.2.2 et figure 4 (simultanéité 0,8 / racine(x - 1), robinets de chasse), § 3.1 (vitesses, 4 bar, 1 bar par logement), tableaux 3 à 11 (unités de charge, diamètres par matériau).
- Moteur `src/dtu6011.js` sans dépendance, 9 tests Node (`node tests/test_dtu6011.js`), tous passés. Les deux écritures de la perte de charge du § 3.2.1.3 (Pa/m et mCE/m) diffèrent d'environ 2 % dans le texte : l'outil prend celle en Pa/m.
- Synoptique `src/synoptique.js` (commun aux deux calculettes) : bandes de niveau qui donnent l'altitude, ajout d'un logement ou d'un nœud par clic relié à la sélection, liaison, déplacement, zoom, suppression ; tronçons colorés selon les alertes, étiquettes Ø, débit et vitesse, pression affichée sur chaque logement.
- Page `cvc.html` et `src/cvc.js` : paramètres, niveaux, panneau de sélection (appareils du logement et tronçon qui l'alimente dans le même panneau), tableaux des tronçons et des pressions, alertes, hypothèses, débit de pointe à copier pour le VRD, exemple, enregistrement et ouverture en JSON, sauvegarde dans le navigateur, thème sombre. `index.html` propose les deux calculettes (VRD à venir).
- Hypothèses de l'outil, affichées dans les résultats : de 2 à 5 appareils, débit par la formule de la figure 4 prolongée et plafonnée à 1 (le DTU ne donne qu'un diamètre) ; moins de 3 robinets de chasse, un seul en fonctionnement ; une seule machine à laver comptée, les lave-vaisselle comptés normalement ; méthode simplifiée vérifiée en pression avec le débit de la méthode générale ; pertes singulières en pourcentage choisi par le projeteur (10 % par défaut, le DTU ne fixe rien).
- Vérifié dans le navigateur (serveur local de `.claude/launch.json`) : exemple R+3, saisie à la souris, modification des appareils, passage en méthode simplifiée, sauvegarde après rechargement. Tuiles CVC de la carte passées en cours, carte régénérée.
- Reste à faire : essai de Marius sur une affaire ; contrôle des 3 m de hauteur piézométrique (Code de la santé publique, art. R. 1321-58, à relire dans Légifrance avant de l'afficher) ; note de calcul à la charte B27 ; calculette VRD.

## 2026-11-28 (validation de la carte)
- Marius valide la carte et demande une saisie graphique : appareils et tronçons se posent et se relient sur un synoptique interactif, minimaliste, cliquable, avec calcul en direct (un tableau avec un rendu figé ne suffit pas). Tuile "Synoptique de saisie" ajoutée ; carte en version 2, validée le 2026-11-28, générée sans alerte.
- Décision : deux calculettes distinctes (CVC et VRD), deux tuiles du Hub, chacune sous la responsabilité de son chargé d'affaires. Interface : le CVC transmet son débit de pointe au VRD (lien en pointillé sur la carte).
- Décision : pas d'Excel à reprendre, on part de la norme.
- Décision : CVC avec les deux méthodes du NF DTU 60.11 P1-1 (août 2013), générale (§ 3.2) et simplifiée (§ 3.3, unités de charge, tableaux 4 à 11 par matériau, conditions d'emploi du § 3.3.1), vérifié dans le texte.
- Décision : surpresseur avec point de fonctionnement, réservoir et pompes.
- Réseau maillé laissé de côté, détaillé à Marius d'après la NF EN 805 (février 2025) § 7.3.5 et annexe A.11.
- Décision : le tracé enterré VRD se saisit sur le même synoptique que le CVC (même composant).
- Reste à faire : coder, d'abord le synoptique et la calculette CVC, puis la calculette VRD.

## 2026-11-28
- Création du projet à partir du modèle `application`, à la demande de Marius : un outil de calcul d'eau froide pour le Hub B27, servant au CVC (dans le bâtiment) et au VRD (diamètres enterrés et pertes de charge pour le surpresseur).
- Cadrage normatif lu dans la bibliothèque : NF DTU 60.11 P1-1 (août 2013) § 1 et § 3.1, NF EN 806-3 (juin 2006) § 1, NF EN 806-2 (novembre 2005) § 15 (surpression). Constat : une seule norme ne couvre pas les deux usages. Détail dans `docs/cahier-des-charges.md`.
- Téléchargés et rangés dans la bibliothèque : NF EN 805 (février 2025) et son guide GA P41-009 (janvier 2003) depuis Batipédia, fascicule 71 du CCTG (2021) depuis le Bulletin officiel du ministère (pas de PDF sur Batipédia). Cahier des charges complété pour le volet VRD (§ 7.2, 7.3, 7.8 et annexes A.9, A.10 de la NF EN 805 ; § 2.7.1 et 2.7.2 du fascicule 71).
- Décision proposée : un seul moteur de pertes de charge (Darcy-Weisbach, Colebrook), deux onglets aux règles différentes.
- `id` validé par Marius et écrit : `2026-11-28-calculette-eau-froide`.
- Carte du parcours, version 1 en brouillon : onglet CVC (appareils, tronçons, débits, diamètres, alertes), onglet VRD (débit de pointe reçu du CVC, tracé, pertes de charge, diamètres, surpresseur), sorties (note de calcul, export pour le fabricant, Hub B27). Générée sans alerte.
- Reste à faire : faire valider la carte, trancher les quatre questions ouvertes.
