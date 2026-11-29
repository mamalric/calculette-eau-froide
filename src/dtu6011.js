/* Calculette Eau froide, volet CVC : moteur de calcul du NF DTU 60.11 P1-1 (août 2013).
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (script classique)
   et aux tests (Node, via module.exports).
   Les valeurs sont relevées dans le texte de la bibliothèque (NF-DTU-60.11-P1-1_2013_AESP-1),
   tableaux et figures lus page par page le 2026-11-28 : la source est rappelée sur chacune. */
(function (racine) {
  "use strict";

  const SOURCE = "NF DTU 60.11 P1-1 (août 2013)";

  /* Appareils. q : débit minimal de calcul en l/s et dmin : diamètre intérieur minimal de
     l'alimentation individuelle en mm (tableau 1) ; coef : coefficient des installations
     individuelles (tableau 2) ; lu : unités de charge (tableau 3) ; chasse : robinet de chasse,
     compté à part dans les parties collectives (§ 3.2.2) ; machine : machine à laver le linge,
     une seule comptée dans la somme des débits (§ 3.2.2).
     Correspondances à noter, le tableau 3 ne reprenant pas toujours les intitulés du tableau 1 :
     lave-mains et bidet valent 1 Lu comme le lavabo ; le poste d'eau est rapproché du
     robinet de jardin ou garage (5 Lu) ; l'urinoir à robinet individuel du robinet de chasse
     d'urinoir (3 Lu) ; le WC à robinet de chasse du robinet de chasse DN 20 (15 Lu). */
  const APPAREILS = [
    { id: "evier",    nom: "Évier",                         court: "Év",   q: 0.20, dmin: 12, coef: 2.5, lu: 2 },
    { id: "lavabo",   nom: "Lavabo",                        court: "Lav",  q: 0.20, dmin: 10, coef: 1.5, lu: 1 },
    { id: "lavemain", nom: "Lave-mains",                    court: "LM",   q: 0.10, dmin: 10, coef: 0.5, lu: 1 },
    { id: "bidet",    nom: "Bidet",                         court: "Bid",  q: 0.20, dmin: 10, coef: 1,   lu: 1 },
    { id: "baignoire",nom: "Baignoire (≤ 150 l)",           court: "Bai",  q: 0.33, dmin: 13, coef: 3,   lu: 4 },
    { id: "douche",   nom: "Douche",                        court: "Dch",  q: 0.20, dmin: 12, coef: 2,   lu: 2 },
    { id: "wc",       nom: "WC à réservoir de chasse",      court: "WC",   q: 0.12, dmin: 10, coef: 0.5, lu: 1 },
    { id: "wccollectif", nom: "WC à réservoir, usage collectif", court: "WCc", q: 0.12, dmin: 10, coef: 1, lu: 1 },
    { id: "wcrobinet",nom: "WC à robinet de chasse",        court: "WCr",  q: 1.50, dmin: null, coef: null, lu: 15, chasse: true },
    { id: "urinoir",  nom: "Urinoir à robinet individuel",  court: "Ur",   q: 0.15, dmin: 10, coef: 0.5, lu: 3 },
    { id: "urinoirsiph", nom: "Urinoir à action siphonique",court: "UrS",  q: 0.50, dmin: null, coef: null, lu: null },
    { id: "lavelinge",nom: "Lave-linge",                    court: "LL",   q: 0.20, dmin: 10, coef: 1,   lu: 2, machine: true },
    { id: "lavevaisselle", nom: "Lave-vaisselle",           court: "LV",   q: 0.10, dmin: 10, coef: 1,   lu: 2 },
    { id: "bac",      nom: "Bac à laver",                   court: "Bac",  q: 0.33, dmin: 13, coef: null, lu: null },
    { id: "poste12",  nom: "Poste d'eau, robinet ½",        court: "PE½",  q: 0.33, dmin: 12, coef: 2,   lu: 5 },
    { id: "poste34",  nom: "Poste d'eau, robinet ¾",        court: "PE¾",  q: 0.42, dmin: 13, coef: 2,   lu: 5 }
  ];
  const APP = Object.fromEntries(APPAREILS.map(a => [a.id, a]));

  /* Robinets de chasse en fonctionnement simultané selon le nombre installé (§ 3.2.2).
     Le texte commence à 3 robinets : en dessous, l'outil en compte un seul (hypothèse). */
  function chassesSimultanees(n) {
    if (n <= 0) return 0;
    if (n <= 3) return 1;
    if (n <= 12) return 2;
    if (n <= 24) return 3;
    if (n <= 50) return 4;
    return 5;
  }

  /* Coefficient de simultanéité des parties collectives (§ 3.2.2, figure 4) :
     y = 0,8 / racine(x - 1), valable pour x > 5. Pour x ≤ 5 le texte renvoie au § 3.2.1.2,
     qui donne un diamètre (figure 1) mais pas de débit : pour le calcul des pertes de charge,
     l'outil prolonge la formule, plafonnée à 1 (hypothèse signalée dans les résultats). */
  function simultaneite(x) {
    if (x <= 1) return 1;
    return Math.min(1, 0.8 / Math.sqrt(x - 1));
  }

  /* Figure 1 : diamètre intérieur minimal d'une installation individuelle en fonction de la
     somme des coefficients (de 2 à 15). Courbe relevée sur la figure, point par point. */
  const FIGURE1 = [[2, 11], [3, 12.3], [4, 13.6], [5, 14.9], [6, 15.8], [7, 16.4], [8, 16.9], [9, 17.5],
                   [10, 18], [11, 18.5], [12, 19], [13, 19.5], [14, 20], [15, 20]];
  function diametreFigure1(somme) {
    if (somme <= FIGURE1[0][0]) return FIGURE1[0][1];
    for (let i = 1; i < FIGURE1.length; i++) {
      const [x1, y1] = FIGURE1[i - 1], [x2, y2] = FIGURE1[i];
      if (somme <= x2) return y1 + (y2 - y1) * (somme - x1) / (x2 - x1);
    }
    return FIGURE1[FIGURE1.length - 1][1];
  }

  /* Matériaux de la méthode simplifiée (tableaux 4 à 11). Chaque colonne : lu = charge
     maximale (somme des Lu), vmu = valeur maximale unitaire d'un point de puisage (null si le
     tableau met un tiret), tube = da x s, di en mm, lmax = longueur maximale de conduite en m
     (null si tiret). Les mêmes tubes servent de catalogue à la méthode générale.
     Cuivre, colonnes 3 à 6 : le tableau admet aussi le 15 x 1,0 (di 13) ; l'outil retient le
     14 x 1,0 pour 3 à 5 Lu et le 16 x 1,0 pour 6 Lu. Multicouche 16 : 16 x 2,25 ou 16 x 2,0,
     di 11,5 ou 12,0 : l'outil retient le plus petit di. */
  const MATERIAUX = {
    cuivre: { nom: "Cuivre", tableau: 4, colonnes: [
      { lu: 1, vmu: null, tube: "12 × 1,0", di: 10, lmax: 20 },
      { lu: 3, vmu: 2, tube: "14 × 1,0", di: 12, lmax: 15 },
      { lu: 4, vmu: 2, tube: "14 × 1,0", di: 12, lmax: 9 },
      { lu: 5, vmu: 2, tube: "14 × 1,0", di: 12, lmax: 7 },
      { lu: 6, vmu: 3, tube: "16 × 1,0", di: 14, lmax: null },
      { lu: 10, vmu: 4, tube: "18 × 1,0", di: 16, lmax: null },
      { lu: 20, vmu: 5, tube: "22 × 1,0", di: 20, lmax: null },
      { lu: 50, vmu: 8, tube: "28 × 1,0", di: 25, lmax: null },
      { lu: 165, vmu: null, tube: "35 × 1,0", di: 32, lmax: null },
      { lu: 430, vmu: null, tube: "42 × 1,0", di: 39, lmax: null } ] },
    inox: { nom: "Acier inoxydable", tableau: 5, colonnes: [
      { lu: 3, vmu: null, tube: "15 × 1,0", di: 13, lmax: 15 },
      { lu: 4, vmu: 3, tube: "15 × 1,0", di: 13, lmax: 9 },
      { lu: 6, vmu: 3, tube: "15 × 1,0", di: 13, lmax: 7 },
      { lu: 10, vmu: 4, tube: "18 × 1,0", di: 16, lmax: null },
      { lu: 20, vmu: 5, tube: "22 × 1,0", di: 19.6, lmax: null },
      { lu: 50, vmu: 8, tube: "28 × 1,2", di: 25.6, lmax: null },
      { lu: 165, vmu: null, tube: "35 × 1,5", di: 32, lmax: null },
      { lu: 430, vmu: null, tube: "42 × 1,5", di: 39, lmax: null } ] },
    pvcc63: { nom: "PVC-C série 6,3", tableau: 6, colonnes: [
      { lu: 80, vmu: null, tube: "DN 32", di: 27.2, lmax: null },
      { lu: 240, vmu: null, tube: "DN 40", di: 34, lmax: null },
      { lu: 570, vmu: null, tube: "DN 50", di: 42.6, lmax: null } ] },
    pvcc4: { nom: "PVC-C série 4", tableau: 7, colonnes: [
      { lu: 3, vmu: null, tube: "16 × 1,8", di: 12.4, lmax: 10 },
      { lu: 4, vmu: null, tube: "16 × 1,8", di: 12.4, lmax: 6 },
      { lu: 5, vmu: 2, tube: "16 × 1,8", di: 12.4, lmax: 5 },
      { lu: 10, vmu: 4, tube: "20 × 2,3", di: 15.4, lmax: null },
      { lu: 20, vmu: 5, tube: "25 × 2,8", di: 19.4, lmax: null },
      { lu: 45, vmu: 8, tube: "32 × 3,6", di: 24.8, lmax: null },
      { lu: 160, vmu: null, tube: "40 × 4,5", di: 31, lmax: null },
      { lu: 420, vmu: null, tube: "50 × 5,6", di: 38.8, lmax: null } ] },
    pex: { nom: "PEX ou PB série 5", tableau: 8, colonnes: [
      { lu: 1, vmu: null, tube: "12 × 1,1", di: 9.8, lmax: 20 },
      { lu: 3, vmu: null, tube: "16 × 1,5", di: 13, lmax: 15 },
      { lu: 4, vmu: 3, tube: "16 × 1,5", di: 13, lmax: 9 },
      { lu: 6, vmu: 3, tube: "16 × 1,5", di: 13, lmax: 7 },
      { lu: 13, vmu: 4, tube: "20 × 1,9", di: 16.2, lmax: null },
      { lu: 25, vmu: 5, tube: "25 × 2,3", di: 20.4, lmax: null },
      { lu: 55, vmu: 8, tube: "32 × 3", di: 26, lmax: null },
      { lu: 180, vmu: null, tube: "40 × 3,7", di: 32.6, lmax: null },
      { lu: 500, vmu: null, tube: "50 × 4,6", di: 40.8, lmax: null } ] },
    ppr: { nom: "PPR série 2,5", tableau: 9, colonnes: [
      { lu: 1, vmu: null, tube: "16 × 2,7", di: 10.6, lmax: 20 },
      { lu: 2, vmu: null, tube: "16 × 2,7", di: 10.6, lmax: 12 },
      { lu: 3, vmu: 2, tube: "16 × 2,7", di: 10.6, lmax: 8 },
      { lu: 3, vmu: 3, tube: "20 × 3,4", di: 13.2, lmax: 15 },
      { lu: 4, vmu: 3, tube: "20 × 3,4", di: 13.2, lmax: 9 },
      { lu: 6, vmu: 3, tube: "20 × 3,4", di: 13.2, lmax: 7 },
      { lu: 13, vmu: 4, tube: "25 × 4,2", di: 16.6, lmax: null },
      { lu: 30, vmu: 5, tube: "32 × 5,4", di: 21.2, lmax: null },
      { lu: 70, vmu: 8, tube: "40 × 6,7", di: 26.6, lmax: null },
      { lu: 200, vmu: null, tube: "50 × 8,4", di: 33.2, lmax: null },
      { lu: 540, vmu: null, tube: "63 × 10,5", di: 42, lmax: null } ] },
    multicouche: { nom: "Multicouche", tableau: 10, colonnes: [
      { lu: 3, vmu: 2, tube: "16 × 2,25", di: 11.5, lmax: 9 },
      { lu: 4, vmu: 2, tube: "16 × 2,25", di: 11.5, lmax: 5 },
      { lu: 5, vmu: 2, tube: "16 × 2,25", di: 11.5, lmax: 4 },
      { lu: 6, vmu: 3, tube: "18 × 2", di: 14, lmax: null },
      { lu: 10, vmu: 4, tube: "20 × 2,5", di: 15, lmax: null },
      { lu: 20, vmu: 5, tube: "26 × 3", di: 20, lmax: null },
      { lu: 55, vmu: 8, tube: "32 × 3", di: 26, lmax: null },
      { lu: 180, vmu: null, tube: "40 × 3,5", di: 33, lmax: null },
      { lu: 540, vmu: null, tube: "50 × 4", di: 42, lmax: null } ] },
    galva: { nom: "Acier galvanisé à chaud", tableau: 11, colonnes: [
      { lu: 6, vmu: 4, tube: "DN 15", di: 16, lmax: 10 },
      { lu: 16, vmu: 8, tube: "DN 20", di: 21.6, lmax: 6 },
      { lu: 40, vmu: null, tube: "DN 25", di: 27.2, lmax: null },
      { lu: 160, vmu: null, tube: "DN 32", di: 35.9, lmax: null },
      { lu: 300, vmu: null, tube: "DN 40", di: 41.8, lmax: null },
      { lu: 600, vmu: null, tube: "DN 50", di: 53, lmax: null } ] }
  };

  /* Catalogue des tubes d'un matériau pour la méthode générale : un tube par diamètre
     intérieur, du plus petit au plus gros. */
  function catalogue(idMat) {
    const vus = new Map();
    for (const c of MATERIAUX[idMat].colonnes) if (!vus.has(c.di)) vus.set(c.di, { tube: c.tube, di: c.di });
    return [...vus.values()].sort((a, b) => a.di - b.di);
  }

  /* Vitesses (§ 3.1) : 2 m/s en sous-sol, vide sanitaire ou local technique, 1,5 m/s en colonne
     montante ; la vitesse obtenue doit rester sous 2 m/s majorés de 10 %. */
  const V_CALCUL = { distribution: 2.0, colonne: 1.5 };
  const V_LIMITE = 2.0 * 1.1;
  const P_STAT_MAX = 4;    // bar au point de puisage (§ 3.1)
  const P_LOGEMENT_MIN = 1; // bar à l'entrée de chaque logement d'un collectif d'habitation (§ 3.1)
  // Hauteur piézométrique d'au moins 3 m en tout point de mise à disposition, à l'heure de pointe
  // (§ 3.1, note 3, qui cite l'article R. 1321-58 du code de la santé publique)
  const P_PUISAGE_MIN = 3 * 1000 * 9.81 / 1e5;

  /* Perte de charge linéaire de l'eau froide (§ 3.2.1.3), formule approchée de Colebrook avec
     une rugosité de 0,1 mm : j = 6 V^1,848 / D^1,279, j en Pa/m, V en m/s, D en m. */
  function jEauFroide(v, diMm) {
    if (v <= 0) return 0;
    return 6 * Math.pow(v, 1.848) / Math.pow(diMm / 1000, 1.279);
  }
  function vitesse(qLs, diMm) {
    const s = Math.PI * Math.pow(diMm / 1000, 2) / 4;
    return qLs / 1000 / s;
  }
  const RHO_G = 1000 * 9.81; // Pa par mètre de colonne d'eau

  /* ------------------------------------------------------------------
     Réseau : { source, noeuds: [...], troncons: [...], parametres }.
     noeud : { id, nom, type: "source" | "noeud" | "groupe", etage, hauteur, appareils: {id: n},
               nombre, logement }
     troncon : { id, de, vers, longueur, emplacement: "distribution" | "colonne", materiau? }
     parametres : { methode: "generale" | "simplifiee", materiau, pMin, pStat, singulieres,
                    usage: "habitation" | "bureaux" | "autre", continu, etages: [{nom, altitude}] }
     ------------------------------------------------------------------ */

  function altitude(reseau, n) {
    const et = (reseau.parametres.etages || [])[n.etage || 0];
    return (et ? Number(et.altitude) || 0 : 0) + (Number(n.hauteur) || 0);
  }

  /* Arbre : fils de chaque noeud, en partant de la source. Un noeud sans chemin depuis la
     source, ou atteint deux fois (boucle), est signalé. */
  function arbre(reseau) {
    const parId = Object.fromEntries(reseau.noeuds.map(n => [n.id, n]));
    const fils = {}, tronconVers = {}, erreurs = [];
    for (const n of reseau.noeuds) fils[n.id] = [];
    for (const t of reseau.troncons) {
      if (!parId[t.de] || !parId[t.vers]) { erreurs.push(`Tronçon ${t.id} : extrémité manquante.`); continue; }
      if (tronconVers[t.vers]) { erreurs.push(`${parId[t.vers].nom || t.vers} est alimenté deux fois : le réseau doit être ramifié.`); continue; }
      tronconVers[t.vers] = t;
      fils[t.de].push(t);
    }
    // Un réseau peut avoir plusieurs compteurs (un par point de livraison) : chacun est la racine
    // de son propre arbre.
    const sources = reseau.noeuds.filter(n => n.type === "source"), source = sources[0];
    const atteints = new Set(), racine = {};
    const ordre = []; // ordre de parcours depuis les sources
    for (const s of sources) {
      const pile = [s.id];
      while (pile.length) {
        const id = pile.pop();
        if (atteints.has(id)) { erreurs.push("Le réseau contient une boucle."); continue; }
        atteints.add(id); ordre.push(id); racine[id] = s.id;
        for (const t of fils[id]) pile.push(t.vers);
      }
    }
    if (!source) erreurs.push("Il manque le point d'alimentation (compteur).");
    for (const n of reseau.noeuds) if (!atteints.has(n.id) && n.type !== "source")
      erreurs.push(`${n.nom || n.id} n'est pas relié au point d'alimentation.`);
    return { parId, fils, tronconVers, source, sources, racine, ordre, atteints, erreurs };
  }

  /* Bilan des appareils en aval d'un ensemble de groupes. */
  function bilanAval(groupes) {
    const compte = {};
    let groupesLogement = 0, groupesTotal = 0;
    for (const g of groupes) {
      const k = Math.max(1, Math.round(Number(g.nombre) || 1));
      groupesTotal += k;
      for (const [id, n] of Object.entries(g.appareils || {})) {
        const nb = Math.max(0, Math.round(Number(n) || 0)) * k;
        if (nb > 0 && APP[id]) compte[id] = (compte[id] || 0) + nb;
      }
    }
    return { compte, groupesTotal };
  }

  /* Débit de calcul de la méthode générale (§ 3.2.2). */
  function debitGeneral(compte) {
    let x = 0, somme = 0, machines = 0, chasses = 0, sommeCoef = 0, coefManquant = false, luTotal = 0,
        luMax = 0, luManquant = false, qMax = 0, dminMax = 0;
    for (const [id, nb] of Object.entries(compte)) {
      const a = APP[id];
      if (a.lu == null) luManquant = true; else { luTotal += a.lu * nb; luMax = Math.max(luMax, a.lu); }
      if (a.coef == null) coefManquant = true; else sommeCoef += a.coef * nb;
      qMax = Math.max(qMax, a.q);
      if (a.dmin) dminMax = Math.max(dminMax, a.dmin);
      if (a.chasse) { chasses += nb; continue; }
      x += nb;
      if (a.machine) machines += nb; else somme += a.q * nb;
    }
    if (machines > 0) somme += APP.lavelinge.q; // une seule machine à laver comptée
    const y = simultaneite(x);
    const actives = chassesSimultanees(chasses);
    const q = y * somme + actives * APP.wcrobinet.q;
    return { x, somme, y, chasses, actives, q, sommeCoef, coefManquant, luTotal, luMax, luManquant, qMax, dminMax };
  }

  /* Méthode simplifiée : plus petite colonne du tableau qui admet la charge, la plus forte
     valeur unitaire et la longueur. */
  function colonneSimplifiee(idMat, luTotal, luMax, longueur) {
    for (const c of MATERIAUX[idMat].colonnes) {
      if (luTotal > c.lu) continue;
      if (c.vmu != null && luMax > c.vmu) continue;
      if (c.lmax != null && longueur > c.lmax) continue;
      return c;
    }
    return null;
  }

  function calculer(reseau) {
    const p = reseau.parametres;
    const a = arbre(reseau);
    const res = { troncons: {}, noeuds: {}, alertes: [], hypotheses: [], erreurs: a.erreurs.slice(), source: null, sources: {} };
    if (!a.source) return res;
    const alerte = (niveau, texte, cible) => res.alertes.push({ niveau, texte, cible });

    if (p.usage === "autre") alerte("haute",
      "Usage hors du domaine du DTU : il vise l'habitation et les bureaux (§ 1) ; la méthode générale ne vise pas santé, hôtels, écoles, internats, stades, casernes, gymnases (§ 3.1, note 4).");
    if (p.methode === "simplifiee" && p.continu) alerte("haute",
      "Méthode simplifiée non utilisable : une utilisation continue (plus de 15 min) l'exclut (§ 3.3.1).");

    // Groupes en aval de chaque noeud, des feuilles vers la source.
    const aval = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const id = a.ordre[i], n = a.parId[id];
      aval[id] = n.type === "groupe" ? [n] : [];
      for (const t of a.fils[id]) aval[id] = aval[id].concat(aval[t.vers]);
    }

    let hypSimult = false, hypChasse = false, hypFig1 = false, hyp2ms = false;
    for (const id of a.ordre) {
      const t = a.tronconVers[id];
      if (!t) continue;
      const groupes = aval[t.vers];
      const { compte, groupesTotal } = bilanAval(groupes);
      const d = debitGeneral(compte);
      const mat = t.materiau || p.materiau;
      const longueur = Math.max(0, Number(t.longueur) || 0);
      const vCalc = V_CALCUL[t.emplacement] || V_CALCUL.distribution;
      const r = { id: t.id, materiau: mat, longueur, ...d, groupesTotal, vCalc };

      if (d.x + d.chasses === 0) { r.vide = true; res.troncons[t.id] = r; continue; }
      if (d.x >= 2 && d.x <= 5) hypSimult = true;
      if (d.chasses > 0 && d.chasses < 3) hypChasse = true;

      // Installation individuelle : un seul logement en aval (§ 3.2.1.2).
      const individuel = groupesTotal === 1 && !d.coefManquant && d.chasses === 0 && d.sommeCoef <= 15;
      let choix = null, diMin = 0, regle = "";
      if (p.methode === "simplifiee") {
        if (d.luManquant) alerte("moyenne", `Tronçon ${t.id} : un appareil n'a pas d'unité de charge au tableau 3, il est ignoré par la méthode simplifiée.`, t.id);
        const c = colonneSimplifiee(mat, d.luTotal, d.luMax, longueur);
        if (c) { choix = { tube: c.tube, di: c.di }; regle = `tableau ${MATERIAUX[mat].tableau}, ${c.lu} Lu maxi`; }
        else alerte("haute", `Tronçon ${t.id} : ${d.luTotal} Lu dépassent le tableau ${MATERIAUX[mat].tableau} (${MATERIAUX[mat].nom}) : passer en méthode générale.`, t.id);
      } else {
        const cat = catalogue(mat);
        if (individuel) {
          diMin = d.x + d.chasses <= 1 ? d.dminMax : diametreFigure1(d.sommeCoef);
          if (d.x >= 2 && d.sommeCoef < 2) hypFig1 = true;
          regle = d.x <= 1 ? "tableau 1" : `figure 1 (somme des coefficients ${fmt(d.sommeCoef, 1)})`;
        } else regle = `vitesse ${fmt(vCalc, 1)} m/s (§ 3.1)`;
        if (t.emplacement !== "colonne") hyp2ms = true;
        choix = cat.find(c => c.di >= diMin - 1e-9 && vitesse(d.q, c.di) <= vCalc + 1e-9) || null;
        if (!choix) alerte("haute", `Tronçon ${t.id} : aucun tube ${MATERIAUX[mat].nom} du DTU ne suffit (${fmt(d.q, 2)} l/s) : diamètre à choisir hors tableau.`, t.id);
      }
      if (t.diForce) {
        const f = catalogue(mat).find(c => c.di === Number(t.diForce));
        if (f) { choix = f; regle = "diamètre imposé"; }
      }
      r.individuel = individuel; r.regle = regle; r.diMin = diMin;
      if (choix) {
        r.tube = choix.tube; r.di = choix.di;
        r.v = vitesse(d.q, choix.di);
        r.j = jEauFroide(r.v, choix.di);
        r.dpLin = r.j * longueur;
        r.dpSing = r.dpLin * (Number(p.singulieres) || 0) / 100;
        r.dp = r.dpLin + r.dpSing;
        if (r.v > V_LIMITE) alerte("haute", `Tronçon ${t.id} : vitesse ${fmt(r.v, 2)} m/s, au-delà de 2 m/s majorés de 10 % (§ 3.1).`, t.id);
      }
      res.troncons[t.id] = r;
    }
    // Règle de conception : en remontant vers le compteur, le diamètre ne diminue jamais. Un
    // tronçon plus petit qu'un tronçon qu'il alimente est porté au diamètre de l'aval.
    let remontes = 0;
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const t = a.tronconVers[a.ordre[i]], r = t && res.troncons[t.id];
      if (!r || r.vide || !r.di) continue;
      const diAval = Math.max(0, ...a.fils[t.vers].map(f => (res.troncons[f.id] || {}).di || 0));
      if (r.di + 1e-9 >= diAval) continue;
      if (t.diForce) { alerte("moyenne", `Tronçon ${t.id} : diamètre imposé (${r.tube}) plus petit que celui d'un tronçon qu'il alimente (di ${fmt(diAval, 1)} mm).`, t.id); continue; }
      const c = catalogue(r.materiau).find(x => x.di >= diAval - 1e-9);
      if (!c) continue;
      Object.assign(r, { tube: c.tube, di: c.di, remonte: true, regle: r.regle + " ; porté au diamètre de l'aval" });
      r.v = vitesse(r.q, c.di); r.j = jEauFroide(r.v, c.di);
      r.dpLin = r.j * r.longueur; r.dpSing = r.dpLin * (Number(p.singulieres) || 0) / 100; r.dp = r.dpLin + r.dpSing;
      remontes++;
    }
    if (remontes) res.hypotheses.push(`Règle de conception : en remontant vers le compteur, le diamètre ne diminue pas ; ${remontes} tronçon${remontes > 1 ? "s ont été portés" : " a été porté"} au diamètre du tronçon qu'il${remontes > 1 ? "s alimentent" : " alimente"}.`);
    if (hypSimult) res.hypotheses.push("De 2 à 5 appareils, le DTU renvoie aux installations individuelles (§ 3.2.1.2), qui donnent un diamètre mais pas de débit : pour les pertes de charge, l'outil prolonge la formule de la figure 4, plafonnée à 1.");
    if (hyp2ms) res.hypotheses.push("Le § 3.1 fixe 2 m/s pour les canalisations en sous-sol, vide sanitaire ou local technique, et 1,5 m/s pour les colonnes montantes ; il ne dit rien des distributions d'étage : le calcul leur applique aussi 2 m/s.");
    if (hypFig1) res.hypotheses.push("Somme des coefficients inférieure à 2 : la figure 1 commence à 2 ; le calcul retient le diamètre lu pour 2 (11 mm).");
    if (hypChasse) res.hypotheses.push("Moins de 3 robinets de chasse : le DTU commence à 3 (un seul en fonctionnement) ; l'outil en compte un seul.");
    if (p.methode === "simplifiee") res.hypotheses.push("Méthode simplifiée : elle suppose des débits de puisage inférieurs à ceux du tableau 1 (§ 3.3.1), à vérifier sur les appareils retenus. Diamètres lus dans le tableau du matériau ; les pressions sont vérifiées avec le débit de la méthode générale (tableau 1 et figure 4) et la perte de charge du § 3.2.1.3.");

    // Pressions, de la source vers les feuilles.
    // Chaque compteur a ses pressions ; à défaut, celles du projet.
    const pres = (s, k) => s[k] != null && s[k] !== "" ? Number(s[k]) || 0 : Number(p[k]) || 0;
    for (const s of a.sources) res.noeuds[s.id] = { p: pres(s, "pMin"), pStat: pres(s, "pStat"), z: altitude(reseau, s) };
    for (const id of a.ordre) {
      const t = a.tronconVers[id];
      if (!t) continue;
      const amont = res.noeuds[t.de], r = res.troncons[t.id], n = a.parId[id];
      const z = altitude(reseau, n);
      const dz = (z - amont.z) * RHO_G / 1e5;
      const pertes = r && r.dp ? r.dp / 1e5 : 0;
      res.noeuds[id] = { p: amont.p - dz - pertes, pStat: amont.pStat - dz, z, dz };
    }
    for (const id of a.ordre) {
      const n = a.parId[id], rn = res.noeuds[id];
      if (n.type !== "groupe") continue;
      if (rn.pStat >= P_STAT_MAX) alerte("moyenne", `${n.nom} : pression statique ${fmt(rn.pStat, 2)} bar, qui doit rester sous 4 bar : réducteur de pression à prévoir (§ 3.1).`, id);
      if (n.logement && p.usage === "habitation" && rn.p < P_LOGEMENT_MIN)
        alerte("haute", `${n.nom} : ${fmt(rn.p, 2)} bar à l'entrée du logement, sous le minimum de 1 bar (§ 3.1).`, id);
      if (rn.p < P_PUISAGE_MIN)
        alerte("haute", `${n.nom} : ${fmt(rn.p, 2)} bar à l'heure de pointe, sous les 3 m de hauteur piézométrique (${fmt(P_PUISAGE_MIN, 2)} bar) exigés en tout point de puisage (§ 3.1, note 3).`, id);
    }
    if (a.ordre.some(id => a.parId[id].type === "groupe")) res.hypotheses.push("La hauteur piézométrique de 3 m exigée en tout point de puisage (§ 3.1, note 3) est contrôlée au point de raccordement de chaque logement ou groupe d'appareils : les pertes à l'intérieur du groupe ne sont pas comptées.");

    // Point le plus défavorisé : le groupe d'appareils à la pression la plus basse, et son chemin.
    let crit = null;
    for (const id of a.ordre) if (a.parId[id].type === "groupe" && res.noeuds[id] && (crit == null || res.noeuds[id].p < res.noeuds[crit].p)) crit = id;
    if (crit) {
      const n = a.parId[crit];
      res.critique = chemin(res, a.tronconVers, crit);
      res.critique.pDepart = res.noeuds[res.critique.depart].p;
      res.critique.p = res.noeuds[crit].p;
      res.critique.seuil = n.logement && p.usage === "habitation" ? P_LOGEMENT_MIN : P_PUISAGE_MIN;
    }

    // Débit de pointe au point d'alimentation : premier tronçon (ou somme s'il en part plusieurs).
    for (const s of a.sources) if (a.fils[s.id].length) res.sources[s.id] = debitGeneral(bilanAval(aval[s.id]).compte);
    res.source = a.source ? res.sources[a.source.id] || null : null;
    return res;
  }

  /* Chemin du point d'alimentation au noeud cible : une étape par tronçon, avec la perte linéaire,
     la perte singulière et le dénivelé en bar, et la pression en aval. */
  function chemin(res, tronconVers, cible) {
    const etapes = [];
    let id = cible;
    while (tronconVers[id]) {
      const t = tronconVers[id], r = res.troncons[t.id] || {}, rn = res.noeuds[id];
      etapes.unshift({ troncon: t.id, de: t.de, vers: t.vers, q: r.q, tube: r.tube, di: r.di, v: r.v, longueur: r.longueur,
        lin: (r.dpLin || 0) / 1e5, sing: (r.dpSing || 0) / 1e5, dz: rn.dz || 0, p: rn.p });
      id = t.de;
    }
    const tot = k => etapes.reduce((s, e) => s + e[k], 0);
    return { noeud: cible, depart: id, etapes, lin: tot("lin"), sing: tot("sing"), dz: tot("dz"), longueur: tot("longueur") };
  }

  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  const API = { SOURCE, APPAREILS, APP, MATERIAUX, V_CALCUL, V_LIMITE, P_STAT_MAX, P_LOGEMENT_MIN, P_PUISAGE_MIN,
    chassesSimultanees, simultaneite, diametreFigure1, catalogue, colonneSimplifiee, jEauFroide,
    vitesse, debitGeneral, arbre, calculer, altitude, chemin, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU6011 = API;
})(this);
