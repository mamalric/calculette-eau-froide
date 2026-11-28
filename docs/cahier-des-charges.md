# Cahier des charges : Calculette Eau froide

Brouillon du 2026-11-28, à valider par Marius et par le collègue VRD avant la carte du parcours.

## Deux usages, deux métiers

| | CVC (plomberie) | VRD |
| --- | --- | --- |
| Périmètre | réseau intérieur, du compteur ou de la pénétration jusqu'aux appareils | réseau extérieur enterré, du branchement concessionnaire jusqu'aux bâtiments |
| Ce qu'on cherche | débit de calcul par tronçon, diamètre, vitesse, pression au point le plus défavorisé | diamètre des canalisations enterrées, pertes de charge, hauteur manométrique du surpresseur |
| Entrées | liste des appareils par logement ou par local, nombre de logements, matériau, longueurs, hauteurs | débit de pointe venant du volet CVC (ou saisi), pression de service disponible au branchement, tracé, longueurs, dénivelés, matériau (PEHD, fonte...) |

Le lien entre les deux : le débit de pointe calculé côté bâtiment devient la donnée d'entrée du réseau enterré. L'outil doit permettre de passer de l'un à l'autre sans ressaisie.

## Une même norme pour les deux ? Non

- NF DTU 60.11 P1-1 (août 2013), § 1 : il donne deux méthodes (générale au § 3.2, simplifiée au § 3.3) pour les canalisations intérieures d'eau froide et chaude sanitaire des bâtiments d'habitation ou de bureaux. Il exclut les réseaux d'adduction, d'arrosage et d'incendie. Par extension, il vise aussi les canalisations d'eau froide qui relient deux bâtiments et les puisages. C'est la base du volet CVC, et il couvre une partie du VRD (liaisons entre bâtiments d'une même opération), mais pas le branchement ni un réseau de distribution de site.
- Domaine limité à l'habitation et aux bureaux : pour un ERP, un établissement de santé ou une cuisine collective, la méthode n'est pas prévue par le texte. À signaler dans la note quand l'usage sort de ce domaine.
- NF EN 806-3 (juin 2006), § 1 : méthode simplifiée européenne par unités de charge, intérieur des bâtiments seulement, hors incendie. Le DTU 60.11 P1-1 la cite en référence normative ; garder la méthode du DTU comme méthode principale.
- NF EN 806-2 (novembre 2005), § 15 : conception de la surpression dans le bâtiment (quand un surpresseur est nécessaire, zones de pression, détermination de la surpression, implantation). Sert au volet surpresseur.
- NF EN 805 (février 2025), § 1 : exigences pour les réseaux d'alimentation extérieurs aux bâtiments, conduites principales et de branchement d'eau potable comprises. C'est la norme du volet VRD.
- Fascicule 71 du CCTG (BO du ministère, mai 2021, en vigueur depuis le 16 octobre 2021), § 2.7.1 : la conception des conduites sous pression s'appuie sur la NF EN 805 et sur son guide d'application AFNOR (GA P41-009, janvier 2003, écrit pour l'édition 2000 de la norme : à lire avec prudence). Le reste du fascicule traite surtout de la fourniture, de la pose, des épreuves et de la réception.
- Conclusion : deux normes, une par métier, avec une zone commune (les liaisons entre bâtiments, que le DTU vise par extension). Elles partagent la même physique (Darcy-Weisbach et Colebrook), donc un seul moteur de pertes de charge suffit, avec des limites de vitesse et des entrées différentes selon l'onglet.

## Volet CVC : ce que le texte fixe déjà (NF DTU 60.11 P1-1, § 3.1)

- Vitesse de calcul : 2 m/s en sous-sol, vide sanitaire ou local technique, 1,5 m/s en colonne montante ; la vitesse obtenue ne dépasse pas 2 m/s majorée de 10 %.
- Pression statique au point de puisage sous 4 bar, sinon réducteur de pression.
- En collectif d'habitation : au moins 1 bar à l'entrée de chaque logement.
- Note 3 du § 3.1 : rappel du Code de la santé publique (art. R. 1321-58) sur la hauteur piézométrique minimale en tout point à l'heure de pointe, et possibilité de surpresseurs au-delà de six étages (art. R. 1321-55). À relire dans Légifrance, version en vigueur, avant de l'afficher dans l'outil.
- Méthode générale : débits minimaux et diamètres intérieurs minimaux par appareil (tableau 1), coefficients des installations individuelles (tableau 2), simultanéité des parties collectives (§ 3.2.2), et passage à la formule de Colebrook au-delà du seuil fixé au § 3.2.1.3.
- Méthode simplifiée : unités de charge Lu par appareil (tableau 3) et tableaux de diamètres par matériau (tableaux 4 à 11 : cuivre, inox, PVC-C, PEX, PB...). Ces tableaux sont en image dans le PDF : les lire page par page au moment du codage.

## Volet VRD : ce que fixent les textes lus le 2026-11-28

- Débit : les conduites se dimensionnent pour le débit maximal demandé, au niveau de service fixé (NF EN 805, § 7.3.1). Partant d'une consommation journalière moyenne, on applique des facteurs de pointe semaine, jour et heure (§ 7.2) ; pour un projet de bâtiments, le débit de pointe vient plutôt du volet CVC. Branchement domestique : diamètre fixé par le débit et la pression de service, en comptant les pertes de tous les composants, compteur compris (§ 7.3.7.1). Branchement non domestique : en accord avec le distributeur d'eau (§ 7.3.7.2).
- Calcul : la norme demande de vérifier les diamètres avec Darcy-Weisbach et Colebrook (§ 7.3.2, formules 1 à 4 en image dans le PDF, à relire au codage), et de fixer la pression de calcul (DP) et la pression maximale de calcul (MDP) aux points nodaux.
- Rugosité : k1 (tuyaux et joints, pertes singulières en plus) ou k2 (tout compris) (§ 7.3.3). Ordre de grandeur de k2 donné à l'annexe A.9 : 0,1 à 0,4 mm pour l'adduction et les conduites principales, 0,4 à 1,0 mm pour les conduites secondaires. Compteurs et pompes se comptent à part. Pertes singulières par coefficients ou par longueurs équivalentes (A.9).
- Vitesses : annexe A.10, plage jugée convenable de 0,5 à 2,0 m/s, jusqu'à 3,5 m/s dans des cas particuliers, et environ 0,8 à 1,4 m/s en refoulement économique. Le fascicule 71 (commentaire du § 2.7.1) donne en eau potable 0,5 m/s au minimum (idéalement 1 m/s) et 1,5 à 2,0 m/s au maximum.
- Pose (fascicule 71, § 2.7.2, utile pour le profil en long) : pente moyenne minimale avec vidange aux points bas et purge d'air aux points hauts, couverture minimale contre le gel et les surcharges. Le commentaire du fascicule cite une pente usuelle de 5 mm/m.
- Stations de pompage (NF EN 805, § 7.8) : choix des pompes pour éviter cavitation, instabilité et surcharge, sécurité de manque d'eau à l'aspiration, pas de démarrages répétés.
- Surpresseur : hauteur manométrique = pression demandée au point le plus défavorisé + pertes de charge + dénivelé - pression minimale disponible au branchement (donnée du concessionnaire, saisie par l'utilisateur), dans la logique de la NF EN 806-2 § 15.3.4. Débit du surpresseur = débit de pointe. Sortie : point de fonctionnement débit / HMT à transmettre au fabricant.
- Incendie exclu (RIA, poteaux) : hors domaine du DTU 60.11 et de la NF EN 806-3 ; la NF EN 805 (§ 7.3.6 et 7.3.7.3) demande d'en tenir compte côté réseau public, avec le distributeur. L'outil l'affichera comme hors calcul.

## Sorties attendues

- Tableau par tronçon : débit cumulé, coefficient de simultanéité, débit de calcul, diamètre retenu, vitesse, perte de charge linéaire et totale, pression résiduelle.
- Alertes : vitesse hors limite, pression sous le minimum ou au-dessus de 4 bar, usage hors domaine du DTU.
- Note de calcul imprimable à la charte B27 (comme la Calculette ECS et Bouclage), chaque valeur avec sa source (texte, édition, paragraphe).
- Export du débit de pointe et de la HMT du surpresseur.

## Questions ouvertes

1. Un seul outil avec deux onglets (Bâtiment, Réseau extérieur), ou deux calculettes qui se passent le débit ? Proposition : un seul outil, deux onglets, un débit transmis de l'un à l'autre.
2. Le collègue VRD a-t-il une calculette Excel actuelle (comme pour les eaux pluviales) à reprendre et à recaler sur une affaire déjà calculée ?
3. Méthode générale et méthode simplifiée du DTU toutes les deux, ou seulement la générale pour commencer ?
4. Surpresseur : uniquement le point de fonctionnement, ou aussi le volume du réservoir et le nombre de pompes ?
