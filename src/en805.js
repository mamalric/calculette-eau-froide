/* Calculette Eau froide, volet VRD : moteur du réseau extérieur enterré (NF EN 805, février
   2025) et du surpresseur (NF EN 806-2, novembre 2005, § 15). Aucune dépendance ni DOM :
   le même fichier sert à la page et aux tests (Node).
   Textes lus dans la bibliothèque le 2026-11-28 ; la source est rappelée sur chaque valeur. */
(function (racine) {
  "use strict";

  const G = 9.81;
  const RHO = 1000;
  /* Viscosité cinématique de l'eau : 1,31 x 10^-6 m²/s, valeur retenue par le NF DTU 60.11 P3
     (août 2013) pour ses tableaux ; c'est celle de l'eau vers 10 °C, température de la
     figure A.3 de la NF EN 805. */
  const NU = 1.31e-6;

  /* Vitesses (NF EN 805, annexe A.10) : 0,5 à 2,0 m/s convenable, jusqu'à 3,5 m/s dans des
     circonstances particulières. */
  const V_MIN = 0.5, V_MAX = 2.0, V_EXCEPTION = 3.5;

  /* Tubes. Fonte ductile : NF EN 545 (décembre 2010), tableau 16 (DE nominal et épaisseur
     minimale de paroi des classes préférentielles) et tableau 9 (revêtement de mortier de
     ciment, 4 mm de DN 40 à 300, 5 mm de DN 350 à 600). Diamètre intérieur estimé :
     DE - 2 x (épaisseur minimale + mortier) ; l'épaisseur réelle est souvent plus forte, donc le
     diamètre intérieur réel un peu plus petit : à recaler sur la fiche du fabricant.
     PEHD : la NF EN 12201-2 n'est pas sur Batipédia (pas de PDF) ; le diamètre intérieur est
     estimé avec une épaisseur égale à DE / SDR, non vérifiée dans un texte : à recaler sur la
     fiche du fabricant. */
  const FONTE = [[40, 56, 3.0, 4], [50, 66, 3.0, 4], [60, 77, 3.0, 4], [65, 82, 3.0, 4], [80, 98, 3.0, 4],
    [100, 118, 3.0, 4], [125, 144, 3.0, 4], [150, 170, 3.0, 4], [200, 222, 3.1, 4], [250, 274, 3.9, 4],
    [300, 326, 4.6, 4], [350, 378, 4.7, 5], [400, 429, 4.8, 5], [450, 480, 5.1, 5], [500, 532, 5.6, 5], [600, 635, 6.7, 5]]
    .map(([dn, de, e, m]) => ({ tube: `DN ${dn}`, de, di: Math.round((de - 2 * (e + m)) * 10) / 10 }));
  const DE_PE = [25, 32, 40, 50, 63, 75, 90, 110, 125, 140, 160, 180, 200, 225, 250, 280, 315];
  const pe = sdr => DE_PE.map(de => ({ tube: `PE ${de} SDR ${sdr}`, de, di: Math.round((de - 2 * de / sdr) * 10) / 10 }));
  const MATERIAUX = {
    pe11: { nom: "PEHD SDR 11", tubes: pe(11), verifie: false },
    pe17: { nom: "PEHD SDR 17", tubes: pe(17), verifie: false },
    fonte: { nom: "Fonte ductile (NF EN 545)", tubes: FONTE, verifie: true }
  };

  function vitesse(qLs, diMm) { return qLs / 1000 / (Math.PI * Math.pow(diMm / 1000, 2) / 4); }

  /* Colebrook (NF EN 805, § 7.3.2, formule 3), résolue par itération. */
  function lambda(re, kM, dM) {
    if (re <= 0) return 0;
    if (re < 2300) return 64 / re; // écoulement laminaire, hors du champ de la formule
    let x = 0.02;
    for (let i = 0; i < 50; i++) {
      const y = 1 / Math.pow(-2 * Math.log10(2.51 / (re * Math.sqrt(x)) + kM / (3.71 * dM)), 2);
      if (Math.abs(y - x) < 1e-12) return y;
      x = y;
    }
    return x;
  }
  /* Perte de pression d'un tronçon (formules 2 et 4), en Pa. */
  function perte(qLs, diMm, longueur, kMm) {
    const v = vitesse(qLs, diMm), d = diMm / 1000;
    const re = v * d / NU;
    const l = lambda(re, kMm / 1000, d);
    const dp = l * longueur / d * RHO / 2 * v * v;
    return { v, re, lambda: l, dp, j: longueur > 0 ? dp / longueur : 0 };
  }

  /* Réseau : { noeuds, troncons, parametres } comme la calculette CVC.
     noeud source : le branchement ; noeud groupe : un bâtiment livré, { debit (l/s, transmis
     par le CVC), pRequise (bar au point de livraison) } ; noeud ordinaire : té ou regard ;
     un noeud peut porter le surpresseur (surpresseur: true).
     troncon : { longueur, materiau?, diForce?, debitForce? }.
     parametres : { materiau, k (mm), singulieres (%), vMax, pMin (pression de service minimale
     disponible au branchement, bar), pStat (pression statique maximale, bar), pCompteur
     (perte du compteur, bar), pAppareils (filtres, disconnecteur..., bar), diBranchement (mm) } */
  function altitude(n) { return Number(n.hauteur) || 0; }

  function calculer(reseau) {
    const p = reseau.parametres;
    const res = { troncons: {}, noeuds: {}, alertes: [], hypotheses: [], erreurs: [], surpresseur: null };
    const alerte = (niveau, texte, cible) => res.alertes.push({ niveau, texte, cible });
    const parId = Object.fromEntries(reseau.noeuds.map(n => [n.id, n]));
    const fils = {}, tronconVers = {};
    for (const n of reseau.noeuds) fils[n.id] = [];
    for (const t of reseau.troncons) {
      if (!parId[t.de] || !parId[t.vers]) continue;
      if (tronconVers[t.vers]) { res.erreurs.push(`${parId[t.vers].nom || t.vers} est alimenté deux fois : le réseau doit être ramifié (le maillé est hors de l'outil).`); continue; }
      tronconVers[t.vers] = t; fils[t.de].push(t);
    }
    const source = reseau.noeuds.find(n => n.type === "source");
    if (!source) { res.erreurs.push("Il manque le branchement."); return res; }
    const ordre = [], vus = new Set(), pile = [source.id];
    while (pile.length) {
      const id = pile.pop();
      if (vus.has(id)) { res.erreurs.push("Le réseau contient une boucle."); continue; }
      vus.add(id); ordre.push(id);
      for (const t of fils[id]) pile.push(t.vers);
    }
    for (const n of reseau.noeuds) if (!vus.has(n.id)) res.erreurs.push(`${n.nom || n.id} n'est pas relié au branchement.`);

    // Débit en aval de chaque noeud : somme des débits de pointe des bâtiments.
    const debitAval = {}, batiments = {};
    for (let i = ordre.length - 1; i >= 0; i--) {
      const id = ordre[i], n = parId[id];
      debitAval[id] = n.type === "groupe" ? Math.max(0, Number(n.debit) || 0) : 0;
      batiments[id] = n.type === "groupe" ? [id] : [];
      for (const t of fils[id]) {
        const q = Number(t.debitForce) > 0 ? Number(t.debitForce) : debitAval[t.vers];
        debitAval[id] += q; batiments[id] = batiments[id].concat(batiments[t.vers]);
      }
    }
    if (Object.keys(batiments).length && reseau.noeuds.filter(n => n.type === "groupe").length > 1)
      res.hypotheses.push("Le débit d'un tronçon est la somme des débits de pointe des bâtiments en aval, sans foisonnement entre bâtiments (côté sécurité). Un débit imposé sur un tronçon remplace cette somme.");

    const k = Number(p.k) || 0, sing = (Number(p.singulieres) || 0) / 100;
    const vMax = Number(p.vMax) || V_MAX;
    for (const id of ordre) {
      const t = tronconVers[id];
      if (!t) continue;
      const q = Number(t.debitForce) > 0 ? Number(t.debitForce) : debitAval[id];
      const mat = MATERIAUX[t.materiau || p.materiau] ? (t.materiau || p.materiau) : "pe11";
      const longueur = Math.max(0, Number(t.longueur) || 0);
      const r = { id: t.id, q, materiau: mat, longueur };
      if (q <= 0) { r.vide = true; res.troncons[t.id] = r; continue; }
      const tubes = MATERIAUX[mat].tubes;
      let choix = tubes.find(c => vitesse(q, c.di) <= vMax + 1e-9) || null;
      if (t.diForce) choix = tubes.find(c => c.di === Number(t.diForce)) || choix;
      if (!choix) { alerte("haute", `Tronçon ${t.id} : aucun tube ${MATERIAUX[mat].nom} de la liste ne tient ${vMax} m/s pour ${fmt(q, 2)} l/s.`, t.id); res.troncons[t.id] = r; continue; }
      Object.assign(r, { tube: choix.tube, di: choix.di, force: !!t.diForce });
      res.troncons[t.id] = r;
    }
    // Règle de conception : en remontant vers le branchement, le diamètre ne diminue jamais. Un
    // tronçon plus petit qu'un tronçon qu'il alimente est porté au diamètre de l'aval.
    let remontes = 0;
    for (let i = ordre.length - 1; i >= 0; i--) {
      const t = tronconVers[ordre[i]], r = t && res.troncons[t.id];
      if (!r || r.vide || !r.di) continue;
      const diAval = Math.max(0, ...fils[t.vers].map(f => (res.troncons[f.id] || {}).di || 0));
      if (r.di + 1e-9 >= diAval) continue;
      if (t.diForce) { alerte("moyenne", `Tronçon ${t.id} : diamètre imposé (${r.tube}) plus petit que celui d'un tronçon qu'il alimente (di ${fmt(diAval, 1)} mm).`, t.id); continue; }
      const c = MATERIAUX[r.materiau].tubes.find(x => x.di >= diAval - 1e-9);
      if (c) { Object.assign(r, { tube: c.tube, di: c.di, remonte: true }); remontes++; }
    }
    if (remontes) res.hypotheses.push(`Règle de conception : en remontant vers le branchement, le diamètre ne diminue pas ; ${remontes} tronçon${remontes > 1 ? "s ont été portés" : " a été porté"} au diamètre du tronçon qu'il${remontes > 1 ? "s alimentent" : " alimente"}.`);
    for (const id of ordre) {
      const t = tronconVers[id], r = t && res.troncons[t.id];
      if (!r || r.vide || !r.di) continue;
      const h = perte(r.q, r.di, r.longueur, k);
      Object.assign(r, { v: h.v, re: h.re, lambda: h.lambda, j: h.j, dpLin: h.dp, dpSing: h.dp * sing, dp: h.dp * (1 + sing) });
      if (h.v > V_EXCEPTION) alerte("haute", `Tronçon ${t.id} : ${fmt(h.v, 2)} m/s, au-delà des 3,5 m/s admis seulement dans des circonstances particulières (NF EN 805, A.10).`, t.id);
      else if (h.v > V_MAX) alerte("moyenne", `Tronçon ${t.id} : ${fmt(h.v, 2)} m/s, au-delà de la plage de 0,5 à 2,0 m/s (NF EN 805, A.10).`, t.id);
      else if (h.v < V_MIN) alerte("moyenne", `Tronçon ${t.id} : ${fmt(h.v, 2)} m/s, sous 0,5 m/s : risque de stagnation (NF EN 805, § 7.3.4 et A.10).`, t.id);
      res.troncons[t.id] = r;
    }

    // Pressions sans surpresseur, depuis le branchement (débit de pointe).
    const pDepart = (Number(p.pMin) || 0) - (Number(p.pCompteur) || 0) - (Number(p.pAppareils) || 0);
    res.noeuds[source.id] = { p: pDepart, pStat: Number(p.pStat) || 0, z: altitude(source) };
    for (const id of ordre) {
      const t = tronconVers[id];
      if (!t) continue;
      const amont = res.noeuds[t.de], r = res.troncons[t.id];
      const z = altitude(parId[id]);
      const dz = (z - amont.z) * RHO * G / 1e5;
      res.noeuds[id] = { p: amont.p - dz - (r && r.dp ? r.dp / 1e5 : 0), pStat: amont.pStat - dz, z, dz };
    }

    // Surpresseur (NF EN 806-2, § 15.2.1 et 15.3.4) : au noeud qui le porte, ou au branchement.
    const siege = reseau.noeuds.find(n => n.surpresseur && vus.has(n.id)) || source;
    let manque = 0, pire = null;
    for (const b of batiments[siege.id] || []) {
      const n = parId[b], requis = Number(n.pRequise) || 0;
      const m = requis - res.noeuds[b].p;
      res.noeuds[b].requis = requis;
      if (pire == null || m > manque) { manque = m; pire = n; }
    }
    const qSurp = debitAval[siege.id];
    const s = { siege: siege.id, nom: siege.nom, q: qSurp, necessaire: manque > 0, dp: Math.max(0, manque), pire: pire ? pire.nom : null };
    s.hmt = s.dp * 1e5 / (RHO * G);
    if (s.necessaire) {
      // la surpression remonte toutes les pressions en aval du siège
      const aval = new Set(), pile2 = [siege.id];
      while (pile2.length) { const id = pile2.pop(); aval.add(id); for (const t of fils[id]) pile2.push(t.vers); }
      for (const id of aval) { res.noeuds[id].pAvecSurp = res.noeuds[id].p + s.dp; res.noeuds[id].pStatSurp = res.noeuds[id].pStat + s.dp; }
      // Raccordement direct sans réservoir sous pression à l'aspiration, critère de vitesse (§ 15.3.5.2 a ;
      // l'autre voie, le critère de pression du b, n'est pas calculée) : la vitesse dans la
      // conduite d'arrivée ne varie pas de plus de 0,15 m/s à chaque mise en route d'une pompe,
      // ni de plus de 0,5 m/s si toutes les pompes s'arrêtent.
      let diB = Number(p.diBranchement) || 0;
      if (!diB) { const t = tronconVers[siege.id] || fils[siege.id][0]; diB = t && res.troncons[t.id] ? res.troncons[t.id].di : 0; }
      s.diBranchement = diB;
      if (!Number(p.diBranchement) && !tronconVers[siege.id] && fils[siege.id].length > 1)
        res.hypotheses.push("Plusieurs départs partent du surpresseur : saisir le diamètre intérieur de la conduite qui arrive au surpresseur pour le choix du raccordement (l'outil prend à défaut le premier départ).");
      if (diB > 0 && qSurp > 0) {
        const vTotale = vitesse(qSurp, diB);
        s.vArret = vTotale;
        s.directPossible = vTotale <= 0.5;
        // Sans réservoir, chaque palier de pompe reste sous 0,15 m/s : nombre minimal de pompes
        // de même débit. Avec réservoir, le texte ne fixe pas de nombre.
        if (s.directPossible) { s.pompes = Math.max(1, Math.ceil(vTotale / 0.15 - 1e-9)); s.qPompe = qSurp / s.pompes; }
      }
    }
    res.surpresseur = s;
    for (const id of ordre) {
      const n = parId[id];
      if (n.type !== "groupe") continue;
      const rn = res.noeuds[id], pFinal = rn.pAvecSurp != null ? rn.pAvecSurp : rn.p;
      if (pFinal + 1e-9 < (Number(n.pRequise) || 0)) alerte("haute", `${n.nom} : ${fmt(pFinal, 2)} bar livrés pour ${fmt(n.pRequise, 2)} bar demandés.`, id);
    }
    // Point le plus défavorisé : le bâtiment au plus grand manque de pression (ou à la plus faible marge), et son chemin.
    let crit = null, marge = null;
    for (const id of ordre) {
      const n = parId[id];
      if (n.type !== "groupe" || !res.noeuds[id]) continue;
      const m = res.noeuds[id].p - (Number(n.pRequise) || 0);
      if (crit == null || m < marge) { crit = id; marge = m; }
    }
    if (crit) {
      const c = chemin(res, tronconVers, crit), rn = res.noeuds[crit];
      Object.assign(c, { pBranchement: Number(p.pMin) || 0, compteur: Number(p.pCompteur) || 0, appareils: Number(p.pAppareils) || 0,
        pDepart, p: rn.p, seuil: Number(parId[crit].pRequise) || 0, surpression: rn.pAvecSurp != null ? s.dp : 0 });
      res.critique = c;
    }
    if (k === 0) alerte("moyenne", "Rugosité nulle : la NF EN 805 demande une rugosité de calcul k1 ou k2 (§ 7.3.3).");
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
    return Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  const API = { NU, V_MIN, V_MAX, V_EXCEPTION, MATERIAUX, vitesse, lambda, perte, calculer, chemin, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.EN805 = API;
})(this);
