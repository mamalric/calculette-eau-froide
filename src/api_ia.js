/* Calculettes Eau froide : pilotage par une IA (convention commune des calculettes B27, décrite
   dans docs/pilotage-ia.md). Ce fichier décrit les outils (nom, rôle, schéma JSON des entrées),
   complète un réseau saisi par un agent (valeurs par défaut, emplacement des tronçons), lance le
   moteur et rend un résumé fait pour être lu par un agent : conformité, valeurs clés en unités
   explicites, alertes qui citent le texte de référence, hypothèses.
   Aucune dépendance, aucun accès au DOM : le même fichier sert aux pages (window.B27_IA, que
   cvc.js et vrd.js exposent en window.B27 et en outils WebMCP), au serveur MCP
   (src/mcp_serveur.js), à la description publiée (b27-outil.json) et aux tests (Node). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const charge = (fichier, global) => { if (racine && racine[global]) return racine[global]; try { return enNode ? require(fichier) : null; } catch (e) { return null; } };
  const D = charge("./dtu6011.js", "DTU6011");   // volet CVC (absent de la page VRD)
  const E = charge("./en805.js", "EN805");       // volet VRD (absent de la page CVC)

  const CONVENTION = "b27-outil 1";
  const OUTIL = {
    id: "calculette-eau-froide",
    nom: "Calculettes Eau froide",
    version: "1",
    url: "https://mamalric.github.io/calculette-eau-froide/",
    description: "Eau froide sanitaire : distribution intérieure selon le NF DTU 60.11 P1-1 (août 2013), lot CVC, et réseau enterré avec surpresseur selon la NF EN 805 et la NF EN 806-2, lot VRD. Le CVC transmet un débit de pointe par point de livraison au VRD.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note."
  };

  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));

  /* ------------------------------------------------------------------ volet CVC */
  const DEF_CVC = { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 10, usage: "habitation", continu: false, etages: [{ nom: "RDC", altitude: 0 }] };

  function schemaCVC() {
    const apps = D ? D.APPAREILS.map(a => a.id) : [];
    const mats = D ? Object.keys(D.MATERIAUX) : [];
    const appProps = Object.fromEntries((D ? D.APPAREILS : []).map(a => [a.id, { type: "integer", minimum: 0, description: `${a.nom} : ${a.q} l/s (tableau 1)` }]));
    return {
      type: "object",
      description: "Réseau d'eau froide intérieur ramifié (arbre) : un ou plusieurs compteurs (type source), des nœuds de dérivation, des groupes d'appareils (logements, blocs sanitaires ou appareil seul) et les tronçons qui les relient. Les coordonnées x et y sont facultatives : la page dispose le synoptique elle-même.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string", description: "Nom de l'affaire." },
        parametres: {
          type: "object",
          description: "Paramètres du projet ; chaque valeur absente prend sa valeur par défaut.",
          properties: {
            methode: { type: "string", enum: ["generale", "simplifiee"], default: "generale", description: "Méthode générale (§ 3.2) ou simplifiée (§ 3.3, exclue si une utilisation dure plus de 15 min)." },
            materiau: { type: "string", enum: mats, default: "cuivre", description: "Matériau par défaut des tronçons (tableaux 4 à 11)." },
            pMin: { type: "number", default: 3, description: "Pression disponible au compteur à l'heure de pointe, en bar (donnée du distributeur)." },
            pStat: { type: "number", default: 4, description: "Pression statique au compteur, en bar." },
            singulieres: { type: "number", default: 10, description: "Pertes singulières en % des pertes linéaires : choix du projeteur, le DTU n'en fixe pas la valeur." },
            usage: { type: "string", enum: ["habitation", "bureaux", "autre"], default: "habitation", description: "autre : hors du domaine du DTU (§ 1), calcul par analogie signalé en alerte." },
            continu: { type: "boolean", default: false, description: "Une utilisation dure plus de 15 min (exclut la méthode simplifiée, § 3.3.1)." },
            etages: { type: "array", description: "Niveaux du bas vers le haut ; l'indice sert de champ etage aux nœuds.", items: { type: "object", required: ["nom", "altitude"], properties: { nom: { type: "string" }, altitude: { type: "number", description: "Altitude du plancher en m, par rapport au compteur." } } } }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" },
              nom: { type: "string" },
              type: { type: "string", enum: ["source", "noeud", "groupe"], description: "source : compteur (point de livraison) ; noeud : dérivation ; groupe : appareils desservis." },
              etage: { type: "integer", minimum: 0, default: 0, description: "Indice du niveau dans parametres.etages." },
              hauteur: { type: "number", default: 0, description: "Hauteur du point au-dessus de son plancher, en m." },
              appareils: { type: "object", description: "Groupe : nombre de chaque appareil, par identifiant.", properties: appProps, additionalProperties: false },
              nombre: { type: "integer", minimum: 1, default: 1, description: "Groupe : nombre de groupes identiques desservis depuis ce point." },
              logement: { type: "boolean", description: "Groupe : entrée d'un logement, où le § 3.1 demande 1 bar au moins en collectif d'habitation. Par défaut vrai en habitation, sauf pour un appareil seul." },
              seul: { type: "boolean", description: "Groupe réduit à un appareil seul (un WC, un lavabo...)." },
              batiment: { type: "string", description: "Nœud : entrée d'un bâtiment de ce nom ; son débit de pointe est donné à part." },
              pMin: { type: "number", description: "Source : pression de pointe propre à ce compteur, en bar (sinon celle du projet)." },
              pStat: { type: "number", description: "Source : pression statique propre à ce compteur, en bar." },
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["de", "vers", "longueur"],
            properties: {
              id: { type: "string", description: "Identifiant ; T1, T2... par défaut." },
              de: { type: "string", description: "Nœud amont (côté compteur)." },
              vers: { type: "string", description: "Nœud aval." },
              longueur: { type: "number", minimum: 0, description: "Longueur développée en m." },
              materiau: { type: "string", enum: mats, description: "Matériau propre au tronçon (sinon celui du projet)." },
              diForce: { type: "number", description: "Diamètre intérieur imposé en mm, pris dans le catalogue du matériau." }
            }
          }
        }
      }
    };
  }

  function completerCVC(entree) {
    const r = copie(entree), erreurs = [], ajouts = [];
    delete r.format;
    const p = r.parametres = Object.assign({}, DEF_CVC, r.parametres || {});
    for (const k of Object.keys(DEF_CVC)) if (!entree || !entree.parametres || entree.parametres[k] == null) ajouts.push(`parametres.${k} = ${JSON.stringify(DEF_CVC[k])} (valeur par défaut)`);
    if (!Array.isArray(p.etages) || !p.etages.length) p.etages = copie(DEF_CVC.etages);
    if (!["generale", "simplifiee"].includes(p.methode)) erreurs.push(`parametres.methode "${p.methode}" inconnue : generale ou simplifiee.`);
    if (D && !D.MATERIAUX[p.materiau]) erreurs.push(`parametres.materiau "${p.materiau}" inconnu : ${Object.keys(D.MATERIAUX).join(", ")}.`);
    if (!["habitation", "bureaux", "autre"].includes(p.usage)) erreurs.push(`parametres.usage "${p.usage}" inconnu : habitation, bureaux ou autre.`);
    if (!Array.isArray(r.noeuds)) { erreurs.push("noeuds doit être une liste."); r.noeuds = []; }
    if (!Array.isArray(r.troncons)) { erreurs.push("troncons doit être une liste."); r.troncons = []; }
    const ids = new Set();
    r.noeuds.forEach((n, i) => {
      if (n.id == null || n.id === "") { n.id = "N" + (i + 1); ajouts.push(`nœud ${i + 1} sans id : ${n.id}`); }
      n.id = String(n.id);
      if (ids.has(n.id)) erreurs.push(`Deux nœuds portent l'id ${n.id}.`); ids.add(n.id);
      if (!["source", "noeud", "groupe"].includes(n.type)) erreurs.push(`Nœud ${n.id} : type "${n.type}" inconnu (source, noeud ou groupe).`);
      n.etage = Number.isInteger(Number(n.etage)) ? Number(n.etage) : 0;
      if (n.etage < 0 || n.etage >= p.etages.length) erreurs.push(`Nœud ${n.id} : etage ${n.etage} hors des ${p.etages.length} niveaux de parametres.etages.`);
      n.hauteur = Number(n.hauteur) || 0;
      if (n.nom == null) n.nom = n.type === "source" ? "Compteur" : "";
      if (n.type === "groupe") {
        n.appareils = n.appareils || {};
        for (const [k, v] of Object.entries(n.appareils)) {
          if (D && !D.APP[k]) erreurs.push(`Nœud ${n.id} : appareil "${k}" inconnu. Appareils : ${D.APPAREILS.map(a => a.id).join(", ")}.`);
          if (!(Number(v) >= 0)) erreurs.push(`Nœud ${n.id} : nombre de ${k} invalide.`);
        }
        n.nombre = Math.max(1, Math.round(Number(n.nombre) || 1));
        if (n.logement == null) { n.logement = p.usage === "habitation" && !n.seul; ajouts.push(`nœud ${n.id} : logement = ${n.logement} (${n.logement ? "habitation : contrôle de 1 bar à l'entrée, § 3.1" : p.usage !== "habitation" ? "usage " + p.usage + " : pas de contrôle de 1 bar par logement" : "appareil seul"})`); }
        if (!n.nom) n.nom = n.id;
      }
    });
    const tids = new Set();
    r.troncons.forEach((t, i) => {
      if (t.id == null || t.id === "") { let k = i + 1; while (r.troncons.some(u => u.id === "T" + k) || tids.has("T" + k)) k++; t.id = "T" + k; }
      t.id = String(t.id);
      if (tids.has(t.id)) erreurs.push(`Deux tronçons portent l'id ${t.id}.`); tids.add(t.id);
      t.de = String(t.de); t.vers = String(t.vers);
      if (!ids.has(t.de) || !ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud ${!ids.has(t.de) ? t.de : t.vers} introuvable.`);
      if (!(Number(t.longueur) >= 0)) { erreurs.push(`Tronçon ${t.id} : longueur manquante ou invalide (m).`); }
      t.longueur = Number(t.longueur) || 0;
      if (t.materiau && D && !D.MATERIAUX[t.materiau]) erreurs.push(`Tronçon ${t.id} : matériau "${t.materiau}" inconnu.`);
    });
    deriverEmplacements(r);
    const col = r.troncons.filter(t => t.emplacement === "colonne").map(t => t.id);
    if (r.troncons.length) ajouts.push(`emplacement déduit des niveaux : ${col.length ? col.join(", ") + " en colonne montante (vitesse de calcul 1,5 m/s), les autres" : "tous les tronçons"} en distribution (2 m/s), § 3.1`);
    return { reseau: r, erreurs, ajouts };
  }

  // L'emplacement découle du tracé : un tronçon qui change de niveau est une colonne montante.
  function deriverEmplacements(r) {
    const parId = Object.fromEntries(r.noeuds.map(n => [n.id, n]));
    for (const t of r.troncons) {
      const a = parId[t.de], b = parId[t.vers];
      if (a && b) t.emplacement = (a.etage || 0) !== (b.etage || 0) ? "colonne" : "distribution";
    }
  }

  function resumeCVC(r, res, complement) {
    const p = r.parametres, parId = Object.fromEntries(r.noeuds.map(n => [n.id, n]));
    const nomDe = id => (parId[id] && parId[id].nom) || id;
    const hautes = res.alertes.filter(a => a.niveau === "haute");
    const erreurs = [...(complement.erreurs || []), ...res.erreurs];
    const conforme = !erreurs.length && !hautes.length && !!res.source;
    const sources = r.noeuds.filter(n => n.type === "source");
    const debits = sources.filter(s => res.sources[s.id]).map(s => {
      const d = res.sources[s.id];
      return { compteur: s.id, nom: s.nom || "Compteur", q_ls: arr(d.q), q_m3h: arr(d.q * 3.6), appareils: d.x + d.chasses };
    });
    let pire = null;
    for (const n of r.noeuds) { const x = res.noeuds[n.id]; if (n.type === "groupe" && x && (!pire || x.p < pire.p_bar)) pire = { id: n.id, nom: n.nom, p_bar: arr(x.p) }; }
    const etage = i => ((p.etages || [])[i] || {}).nom || String(i);
    return {
      outil: "eau_froide_cvc",
      texte_reference: D.SOURCE + ", réseaux d'alimentation d'eau froide",
      methode: p.methode === "simplifiee" ? "simplifiée (§ 3.3)" : "générale (§ 3.2)",
      conforme,
      verdict: erreurs.length ? `Réseau incomplet ou invalide : ${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""} à corriger.`
        : !res.source ? "Aucun appareil relié au compteur : pas de débit de pointe."
        : hautes.length ? `Non conforme : ${hautes.length} alerte${hautes.length > 1 ? "s" : ""} haute${hautes.length > 1 ? "s" : ""} (vitesse, pression ou domaine du DTU).`
        : `Conforme au § 3.1 du NF DTU 60.11 P1-1 (vitesses et pressions)${res.alertes.length ? `, avec ${res.alertes.length} point${res.alertes.length > 1 ? "s" : ""} d'attention` : ""}.`,
      debits_pointe: debits,
      pression_la_plus_basse: pire,
      troncons: r.troncons.map(t => {
        const x = res.troncons[t.id] || {};
        if (x.vide) return { id: t.id, de: t.de, vers: t.vers, vide: true, remarque: "aucun appareil en aval" };
        return { id: t.id, de: t.de, vers: t.vers, emplacement: t.emplacement, longueur_m: arr(x.longueur, 2), materiau: x.materiau, appareils_aval: x.x != null ? x.x + x.chasses : null,
          q_ls: arr(x.q), tube: x.tube || null, di_mm: arr(x.di, 1), v_ms: arr(x.v, 2), j_pa_m: arr(x.j, 1), dp_bar: arr((x.dp || 0) / 1e5, 4), regle: x.regle || null, ...(x.remonte ? { porte_au_diametre_aval: true } : {}) };
      }),
      points: r.noeuds.filter(n => n.type !== "noeud" || n.batiment).map(n => {
        const x = res.noeuds[n.id] || {}, ctl = [];
        if (n.type === "groupe" && x.p != null) {
          if (n.logement && p.usage === "habitation") ctl.push(x.p >= D.P_LOGEMENT_MIN ? "au moins 1 bar à l'entrée du logement (§ 3.1) : respecté" : "moins de 1 bar à l'entrée du logement (§ 3.1) : non respecté");
          ctl.push(x.p >= D.P_PUISAGE_MIN ? "3 m de hauteur piézométrique (§ 3.1, note 3) : respecté" : "3 m de hauteur piézométrique (§ 3.1, note 3) : non respecté");
          if (x.pStat >= D.P_STAT_MAX) ctl.push("pression statique de 4 bar ou plus : réducteur de pression à prévoir (§ 3.1)");
        }
        return { id: n.id, nom: n.nom, type: n.type, niveau: etage(n.etage), ...(n.batiment ? { batiment: n.batiment } : {}), ...(n.type === "groupe" ? { appareils: n.appareils, nombre: n.nombre, logement: !!n.logement } : {}),
          altitude_m: arr(x.z, 2), p_pointe_bar: arr(x.p), p_statique_bar: arr(x.pStat), controles: ctl };
      }),
      point_critique: res.critique ? { id: res.critique.noeud, nom: nomDe(res.critique.noeud), depuis: res.critique.depart, p_depart_bar: arr(res.critique.pDepart), p_bar: arr(res.critique.p), seuil_bar: arr(res.critique.seuil),
        pertes_lineaires_bar: arr(res.critique.lin, 4), pertes_singulieres_bar: arr(res.critique.sing, 4), denivele_bar: arr(res.critique.dz, 4), longueur_m: arr(res.critique.longueur, 1),
        chemin: res.critique.etapes.map(e => ({ troncon: e.troncon, q_ls: arr(e.q), tube: e.tube, v_ms: arr(e.v, 2), longueur_m: arr(e.longueur, 2), p_aval_bar: arr(e.p) })) } : null,
      alertes: res.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ...(a.cible ? { cible: a.cible } : {}) })),
      erreurs,
      hypotheses: res.hypotheses,
      completions: complement.ajouts || []
    };
  }

  function calculerCVC(entree) {
    if (!D) throw new Error("Moteur du NF DTU 60.11 absent (src/dtu6011.js).");
    const c = completerCVC(entree);
    const res = D.calculer(c.reseau);
    return { reseau: c.reseau, resultat: res, resume: resumeCVC(c.reseau, res, c) };
  }

  // Le petit collectif R+3 de l'exemple de la page, sans coordonnées.
  function exempleCVC() {
    const T3 = { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1, lavevaisselle: 1 };
    const T4 = { evier: 1, lavabo: 2, baignoire: 1, douche: 1, wc: 2, lavelinge: 1, lavevaisselle: 1 };
    const r = {
      projet: "Exemple, petit collectif R+3",
      parametres: { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 10, usage: "habitation", continu: false,
        etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }, { nom: "R+3", altitude: 9 }] },
      noeuds: [{ id: "C", nom: "Compteur", type: "source", etage: 0, hauteur: 0 }, { id: "N1", nom: "Pied de colonne", type: "noeud", etage: 0, hauteur: 0 }],
      troncons: [{ id: "T1", de: "C", vers: "N1", longueur: 12 }]
    };
    let n = 5, t = 5;
    for (let et = 1; et <= 3; et++) {
      r.noeuds.push({ id: "N" + (et + 1), nom: "", type: "noeud", etage: et, hauteur: 0 });
      r.troncons.push({ id: "T" + (et + 1), de: et === 1 ? "N1" : "N" + et, vers: "N" + (et + 1), longueur: 3 });
    }
    for (let et = 1; et <= 3; et++) {
      const amont = "N" + (et + 1);
      r.noeuds.push({ id: "N" + n, nom: "T3", type: "groupe", etage: et, hauteur: 0, nombre: 2, logement: true, appareils: { ...T3 } });
      r.troncons.push({ id: "T" + t++, de: amont, vers: "N" + n++, longueur: 6 });
      r.noeuds.push({ id: "N" + n, nom: "T4", type: "groupe", etage: et, hauteur: 0, nombre: 1, logement: true, appareils: { ...T4 } });
      r.troncons.push({ id: "T" + t++, de: amont, vers: "N" + n++, longueur: 8 });
    }
    return r;
  }

  /* ------------------------------------------------------------------ volet VRD */
  const DEF_VRD = { materiau: "pe11", k: 0.4, singulieres: 0, vMax: 1.5, pMin: 2.5, pStat: 4, pCompteur: 0.3, pAppareils: 0.2, diBranchement: 0, etages: [{ nom: "Terrain", altitude: 0 }] };

  function schemaVRD() {
    const mats = E ? Object.keys(E.MATERIAUX) : [];
    return {
      type: "object",
      description: "Réseau d'eau potable enterré ramifié, du branchement (type source) aux bâtiments (type groupe), avec un surpresseur éventuel. Le maillé est hors de l'outil. Les coordonnées x et y sont facultatives.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string" },
        parametres: {
          type: "object", description: "Paramètres du projet ; chaque valeur absente prend sa valeur par défaut.",
          properties: {
            materiau: { type: "string", enum: mats, default: "pe11", description: "Matériau par défaut. Diamètres intérieurs du PEHD estimés (DE/SDR), à recaler sur la fiche du fabricant." },
            k: { type: "number", default: 0.4, description: "Rugosité de calcul en mm (NF EN 805, § 7.3.3)." },
            singulieres: { type: "number", default: 0, description: "Pertes singulières en % des pertes linéaires." },
            vMax: { type: "number", default: 1.5, description: "Vitesse de choix des diamètres en m/s (plage 0,5 à 2,0 m/s de la NF EN 805, A.10)." },
            pMin: { type: "number", default: 2.5, description: "Pression au branchement à l'heure de pointe, en bar." },
            pStat: { type: "number", default: 4, description: "Pression statique au branchement, en bar." },
            pCompteur: { type: "number", default: 0.3, description: "Perte de charge du compteur, en bar." },
            pAppareils: { type: "number", default: 0.2, description: "Pertes des appareils du branchement (clapet, filtre), en bar." },
            diBranchement: { type: "number", default: 0, description: "Diamètre intérieur de la conduite qui arrive au surpresseur, en mm (0 : celui du premier départ)." }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" }, nom: { type: "string" },
              type: { type: "string", enum: ["source", "noeud", "groupe"], description: "source : branchement ; noeud : té ; groupe : bâtiment desservi." },
              hauteur: { type: "number", default: 0, description: "Cote altimétrique du point, en m." },
              debit: { type: "number", description: "Bâtiment : débit de pointe transmis par le CVC, en l/s." },
              pRequise: { type: "number", description: "Bâtiment : pression requise à son entrée, en bar." },
              surpresseur: { type: "boolean", description: "Le surpresseur est à ce point (branchement ou té)." },
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["de", "vers", "longueur"],
            properties: {
              id: { type: "string" }, de: { type: "string" }, vers: { type: "string" },
              longueur: { type: "number", minimum: 0, description: "Longueur en m." },
              materiau: { type: "string", enum: mats },
              diForce: { type: "number", description: "Diamètre intérieur imposé, en mm." },
              debitForce: { type: "number", description: "Débit imposé sur le tronçon, en l/s (remplace la somme des bâtiments en aval)." }
            }
          }
        }
      }
    };
  }

  function completerVRD(entree) {
    const r = copie(entree), erreurs = [], ajouts = [];
    delete r.format;
    const p = r.parametres = Object.assign({}, DEF_VRD, r.parametres || {});
    for (const k of Object.keys(DEF_VRD)) if (k !== "etages" && (!entree || !entree.parametres || entree.parametres[k] == null)) ajouts.push(`parametres.${k} = ${JSON.stringify(DEF_VRD[k])} (valeur par défaut)`);
    if (!Array.isArray(p.etages) || !p.etages.length) p.etages = copie(DEF_VRD.etages);
    if (E && !E.MATERIAUX[p.materiau]) erreurs.push(`parametres.materiau "${p.materiau}" inconnu : ${Object.keys(E.MATERIAUX).join(", ")}.`);
    if (!Array.isArray(r.noeuds)) { erreurs.push("noeuds doit être une liste."); r.noeuds = []; }
    if (!Array.isArray(r.troncons)) { erreurs.push("troncons doit être une liste."); r.troncons = []; }
    const ids = new Set();
    r.noeuds.forEach((n, i) => {
      if (n.id == null || n.id === "") n.id = "N" + (i + 1);
      n.id = String(n.id);
      if (ids.has(n.id)) erreurs.push(`Deux nœuds portent l'id ${n.id}.`); ids.add(n.id);
      if (!["source", "noeud", "groupe"].includes(n.type)) erreurs.push(`Nœud ${n.id} : type "${n.type}" inconnu (source, noeud ou groupe).`);
      n.etage = 0; n.hauteur = Number(n.hauteur) || 0;
      if (n.nom == null || n.nom === "") n.nom = n.type === "source" ? "Branchement" : n.id;
      if (n.type === "groupe") {
        if (!(Number(n.debit) > 0)) erreurs.push(`Bâtiment ${n.id} : débit de pointe manquant (l/s), à prendre dans le résultat du volet CVC.`);
        if (n.pRequise == null) { n.pRequise = 0; ajouts.push(`bâtiment ${n.id} : pRequise = 0 bar (aucune pression demandée)`); }
        n.nombre = 1;
      }
    });
    const tids = new Set();
    r.troncons.forEach((t, i) => {
      if (t.id == null || t.id === "") { let k = i + 1; while (r.troncons.some(u => u.id === "T" + k) || tids.has("T" + k)) k++; t.id = "T" + k; }
      t.id = String(t.id);
      if (tids.has(t.id)) erreurs.push(`Deux tronçons portent l'id ${t.id}.`); tids.add(t.id);
      t.de = String(t.de); t.vers = String(t.vers);
      if (!ids.has(t.de) || !ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud ${!ids.has(t.de) ? t.de : t.vers} introuvable.`);
      if (!(Number(t.longueur) >= 0)) erreurs.push(`Tronçon ${t.id} : longueur manquante ou invalide (m).`);
      t.longueur = Number(t.longueur) || 0;
      if (t.materiau && E && !E.MATERIAUX[t.materiau]) erreurs.push(`Tronçon ${t.id} : matériau "${t.materiau}" inconnu.`);
    });
    return { reseau: r, erreurs, ajouts };
  }

  function resumeVRD(r, res, complement) {
    const parId = Object.fromEntries(r.noeuds.map(n => [n.id, n])), p = r.parametres;
    const fr = x => String(x).replace(".", ","), hyp = res.hypotheses.slice(), defaut = k => (complement.ajouts || []).some(a => a.startsWith(`parametres.${k} =`));
    const enlevees = ["pCompteur", "pAppareils"].filter(defaut);
    if (enlevees.length) hyp.push(`Pertes prises par défaut et retranchées de la pression au branchement, qui pèsent sur le besoin de surpression : ${enlevees.map(k => k === "pCompteur" ? `compteur ${fr(p.pCompteur)} bar` : `autres appareils du branchement (disconnecteur, filtre) ${fr(p.pAppareils)} bar`).join(", ")}. À confirmer ou mettre à 0 si la pression donnée est déjà prise après ces appareils.`);
    if (defaut("pMin")) hyp.push(`Pression au branchement prise par défaut (${fr(p.pMin)} bar) : à remplacer par la donnée du distributeur.`);
    const mats = new Set([p.materiau, ...r.troncons.map(t => t.materiau).filter(Boolean)]);
    for (const m of mats) if (E.MATERIAUX[m] && !E.MATERIAUX[m].verifie) hyp.push(`${E.MATERIAUX[m].nom} : diamètre intérieur estimé avec une épaisseur DE / SDR, la NF EN 12201-2 n'étant pas disponible : à recaler sur la fiche du fabricant.`);
    const hautes = res.alertes.filter(a => a.niveau === "haute");
    const erreurs = [...(complement.erreurs || []), ...res.erreurs];
    const source = r.noeuds.find(n => n.type === "source");
    const depart = source ? r.troncons.filter(t => t.de === source.id).reduce((s, t) => s + ((res.troncons[t.id] || {}).q || 0), 0) : 0;
    const s = res.surpresseur;
    return {
      outil: "eau_froide_vrd",
      textes_reference: "NF EN 805 (vitesses A.10, rugosité § 7.3.3), NF EN 806-2 (surpresseur, § 15)",
      conforme: !erreurs.length && !hautes.length && !!source,
      verdict: erreurs.length ? `Réseau incomplet ou invalide : ${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""} à corriger.`
        : hautes.length ? `Non conforme : ${hautes.length} alerte${hautes.length > 1 ? "s" : ""} haute${hautes.length > 1 ? "s" : ""} (vitesse ou pression livrée).`
        : `Pressions demandées tenues${s && s.necessaire ? " avec le surpresseur" : ""}${res.alertes.length ? `, avec ${res.alertes.length} point${res.alertes.length > 1 ? "s" : ""} d'attention` : ""}.`,
      debit_branchement_ls: arr(depart), debit_branchement_m3h: arr(depart * 3.6),
      troncons: r.troncons.map(t => {
        const x = res.troncons[t.id] || {};
        if (x.vide) return { id: t.id, de: t.de, vers: t.vers, vide: true };
        return { id: t.id, de: t.de, vers: t.vers, longueur_m: arr(x.longueur, 2), materiau: x.materiau, q_ls: arr(x.q), tube: x.tube || null, di_mm: arr(x.di, 1), v_ms: arr(x.v, 2),
          lambda: arr(x.lambda, 4), j_pa_m: arr(x.j, 1), dp_bar: arr((x.dp || 0) / 1e5, 4), ...(x.force ? { diametre_impose: true } : {}), ...(x.remonte ? { porte_au_diametre_aval: true } : {}) };
      }),
      points: r.noeuds.map(n => {
        const x = res.noeuds[n.id] || {};
        const pf = x.pAvecSurp != null ? x.pAvecSurp : x.p;
        return { id: n.id, nom: n.nom, type: n.type, cote_m: arr(n.hauteur, 2), ...(n.surpresseur ? { surpresseur: true } : {}), p_pointe_sans_surpresseur_bar: arr(x.p), p_statique_bar: arr(x.pStat),
          ...(x.pAvecSurp != null ? { p_pointe_avec_surpresseur_bar: arr(x.pAvecSurp), p_statique_avec_surpresseur_bar: arr(x.pStatSurp) } : {}),
          ...(n.type === "groupe" ? { debit_ls: arr(Number(n.debit)), p_requise_bar: arr(Number(n.pRequise) || 0), marge_bar: arr(pf - (Number(n.pRequise) || 0)) } : {}) };
      }),
      surpresseur: s ? { necessaire: s.necessaire, au_point: s.siege, nom: s.nom, q_ls: arr(s.q), surpression_bar: arr(s.dp), hmt_mce: arr(s.hmt, 2), batiment_dimensionnant: s.pire,
        ...(s.necessaire ? { di_arrivee_mm: arr(s.diBranchement, 1), v_arret_ms: arr(s.vArret, 3), sans_reservoir_aspiration: s.directPossible, pompes_minimum: s.pompes || null, q_pompe_ls: arr(s.qPompe),
          reservoir_aspiration: s.directPossible ? "réservoir sous pression côté aspiration non obligatoire en raccordement direct : la vitesse dans la conduite d'arrivée varie de 0,5 m/s au plus à l'arrêt de toutes les pompes (NF EN 806-2, § 15.3.5.2 a) ; pompes de même débit pour rester sous 0,15 m/s à chaque mise en route"
            : s.vArret != null ? "réservoir sous pression côté aspiration nécessaire en raccordement direct : la vitesse dans la conduite d'arrivée varie de plus de 0,5 m/s à l'arrêt de toutes les pompes (NF EN 806-2, § 15.3.5.2 a), sauf si le critère de pression du § 15.3.5.2 b est garanti. Nombre et débit des pompes à définir avec le fabricant. Raccordement indirect : bâche à l'air libre exigée seulement si, du fait du soutirage par le surpresseur, la pression minimale de débit ne peut pas être obtenue au point de soutirage le plus élevé, ou si l'eau du réseau public peut se mélanger à celle d'un réseau privé, outre les exigences nationales ou locales (§ 15.3.5.3)."
            : "non vérifié : diamètre de la conduite d'arrivée inconnu (parametres.diBranchement)" } : {}),
        role_du_champ_surpresseur: "un nœud marqué surpresseur: true indique où il serait placé (le branchement à défaut) ; le calcul dit toujours s'il est nécessaire" } : null,
      point_critique: res.critique ? { id: res.critique.noeud, nom: (parId[res.critique.noeud] || {}).nom, p_branchement_bar: arr(res.critique.pBranchement), p_depart_bar: arr(res.critique.pDepart), p_bar: arr(res.critique.p), seuil_bar: arr(res.critique.seuil),
        surpression_bar: arr(res.critique.surpression), chemin: res.critique.etapes.map(e => ({ troncon: e.troncon, q_ls: arr(e.q), tube: e.tube, v_ms: arr(e.v, 2), longueur_m: arr(e.longueur, 2), p_aval_bar: arr(e.p) })) } : null,
      alertes: res.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ...(a.cible ? { cible: a.cible } : {}) })),
      erreurs,
      hypotheses: hyp,
      completions: complement.ajouts || []
    };
  }

  function calculerVRD(entree) {
    if (!E) throw new Error("Moteur NF EN 805 absent (src/en805.js).");
    const c = completerVRD(entree);
    const res = E.calculer(c.reseau);
    return { reseau: c.reseau, resultat: res, resume: resumeVRD(c.reseau, res, c) };
  }

  // Les trois bâtiments de l'exemple de la page, sans coordonnées.
  function exempleVRD() {
    return {
      projet: "Exemple, trois bâtiments",
      parametres: copie(DEF_VRD),
      noeuds: [
        { id: "B", nom: "Branchement", type: "source", hauteur: 100, surpresseur: true },
        { id: "N1", nom: "Té 1", type: "noeud", hauteur: 101 },
        { id: "N2", nom: "Bât A", type: "groupe", hauteur: 102.5, debit: 1.2, pRequise: 3.0 },
        { id: "N3", nom: "Té 2", type: "noeud", hauteur: 101.5 },
        { id: "N4", nom: "Bât B", type: "groupe", hauteur: 102, debit: 0.9, pRequise: 2.5 },
        { id: "N5", nom: "Bât C", type: "groupe", hauteur: 103, debit: 1.5, pRequise: 3.5 }],
      troncons: [
        { id: "T1", de: "B", vers: "N1", longueur: 45 }, { id: "T2", de: "N1", vers: "N2", longueur: 12 }, { id: "T3", de: "N1", vers: "N3", longueur: 60 },
        { id: "T4", de: "N3", vers: "N4", longueur: 10 }, { id: "T5", de: "N3", vers: "N5", longueur: 70 }]
    };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    const out = {};
    if (D) out.cvc = {
      texte_reference: D.SOURCE,
      appareils: D.APPAREILS.map(a => ({ id: a.id, nom: a.nom, q_ls: a.q, dmin_mm: a.dmin, unites_de_charge: a.lu, ...(a.chasse ? { robinet_de_chasse: true } : {}), ...(a.machine ? { machine_a_laver: true } : {}) })),
      materiaux: Object.entries(D.MATERIAUX).map(([id, m]) => ({ id, nom: m.nom, tableau: m.tableau, tubes: D.catalogue(id).map(c => ({ tube: c.tube, di_mm: c.di })) })),
      vitesses_de_calcul_ms: D.V_CALCUL, vitesse_limite_ms: D.V_LIMITE, pression_logement_min_bar: D.P_LOGEMENT_MIN, pression_statique_max_bar: D.P_STAT_MAX, pression_puisage_min_bar: arr(D.P_PUISAGE_MIN)
    };
    if (E) out.vrd = {
      textes_reference: "NF EN 805, NF EN 806-2, NF EN 545 (fonte ductile)",
      materiaux: Object.entries(E.MATERIAUX).map(([id, m]) => ({ id, nom: m.nom, diametres_verifies: m.verifie, tubes: m.tubes.map(c => ({ tube: c.tube, de_mm: c.de, di_mm: c.di })) })),
      vitesses_ms: { min: E.V_MIN, max: E.V_MAX, exception: E.V_EXCEPTION }
    };
    return out;
  }

  /* ------------------------------------------------------------------ outils
     Chaque outil : nom (unique entre les calculettes B27 : préfixe de l'outil), titre, rôle,
     schéma JSON de l'entrée, lecture seule ou non, et où il tourne : "partout" (page, serveur MCP,
     Node) ou "page" (il agit sur la page ouverte : synoptique, note). */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    const L = [];
    L.push({ name: "eau_froide_catalogue", title: "Catalogue des appareils et des tubes", lieu: "partout", lecture: true,
      description: "Rend les appareils sanitaires (identifiants, débits de base du tableau 1 et unités de charge du NF DTU 60.11 P1-1) et les matériaux avec leurs tubes, pour le volet CVC et le volet VRD. À lire avant de saisir un réseau.",
      inputSchema: sansEntree, executer: () => catalogue() });
    if (D) {
      L.push({ name: "eau_froide_cvc_exemple", title: "Exemple de réseau CVC", lieu: "partout", lecture: true,
        description: "Rend un réseau d'eau froide intérieur complet (petit collectif R+3) au format attendu par eau_froide_cvc_calculer : modèle à recopier.",
        inputSchema: sansEntree, executer: () => exempleCVC() });
      L.push({ name: "eau_froide_cvc_calculer", title: "Calculer l'eau froide intérieure (NF DTU 60.11)", lieu: "partout", lecture: true,
        description: "Dimensionne la distribution intérieure d'eau froide, du compteur aux appareils, selon le NF DTU 60.11 P1-1 (août 2013) : débits de pointe par compteur, diamètres, vitesses, pertes de charge, pressions à l'heure de pointe, contrôles du § 3.1 (vitesse limite, 1 bar par logement, 3 m de hauteur piézométrique, 4 bar statique). Rend conforme, verdict, alertes citées et hypothèses. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schemaCVC() } }, executer: a => calculerCVC(a && a.reseau).resume });
    }
    if (E) {
      L.push({ name: "eau_froide_vrd_exemple", title: "Exemple de réseau VRD", lieu: "partout", lecture: true,
        description: "Rend un réseau d'eau potable enterré complet (trois bâtiments et un surpresseur) au format attendu par eau_froide_vrd_calculer.",
        inputSchema: sansEntree, executer: () => exempleVRD() });
      L.push({ name: "eau_froide_vrd_calculer", title: "Calculer le réseau enterré et le surpresseur (NF EN 805)", lieu: "partout", lecture: true,
        description: "Dimensionne le réseau d'eau potable enterré, du branchement aux bâtiments, selon la NF EN 805 et la NF EN 806-2 : diamètres, vitesses, pertes de charge (Colebrook-White), pressions livrées et surpresseur (surpression, HMT, raccordement direct, nombre de pompes). Les débits des bâtiments viennent du volet CVC (debits_pointe). Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schemaVRD() } }, executer: a => calculerVRD(a && a.reseau).resume });
    }
    return L;
  }
  // Outils propres à une page : ils agissent sur le réseau affiché. execute est donné par la page.
  function outilsPage(volet) {
    const V = volet === "vrd" ? "VRD" : "CVC", schema = volet === "vrd" ? schemaVRD : schemaCVC;
    return [
      { name: `eau_froide_${volet}_lire`, title: `Lire le réseau ${V} de la page`, lieu: "page", lecture: true,
        description: `Rend le réseau ${V} affiché dans la page (celui que l'utilisateur a saisi) et le résumé de son calcul.`, inputSchema: sansEntree },
      { name: `eau_froide_${volet}_charger`, title: `Charger un réseau ${V} dans la page`, lieu: "page", lecture: false,
        description: `Remplace le réseau ${V} de la page par celui donné, dispose le synoptique s'il n'a pas de coordonnées, recalcule et rend le résumé. Le réseau remplacé reste récupérable par eau_froide_${volet}_restaurer.`,
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } } },
      { name: `eau_froide_${volet}_restaurer`, title: `Restaurer le réseau ${V} d'avant`, lieu: "page", lecture: false,
        description: `Remet dans la page le réseau ${V} qu'avait remplacé le dernier eau_froide_${volet}_charger.`, inputSchema: sansEntree },
      { name: `eau_froide_${volet}_note`, title: `Note de calcul ${V}`, lieu: "page", lecture: true,
        description: `Produit la note de calcul ${V} à la charte B27 (page de garde, hypothèses, synoptique, tableaux, conclusion) pour le réseau de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.`,
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : la note s'ouvre dans un nouvel onglet (enregistrée en fichier si le navigateur bloque la fenêtre) ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }

  // Forme publiée (b27-outil.json, tools/list) : sans la fonction executer.
  const publie = o => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, lieu: o.lieu, annotations: { readOnlyHint: o.lecture, ...(o.lecture ? {} : { destructiveHint: false }), idempotentHint: true, openWorldHint: false } });

  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [
        { url: OUTIL.url + "cvc.html", volet: "cvc", titre: "Dimensionnement Eau froide sanitaire (CVC)", api: "window.B27", webmcp: true },
        { url: OUTIL.url + "vrd.html", volet: "vrd", titre: "Réseau d'eau potable et surpresseur (VRD)", api: "window.B27", webmcp: true }
      ],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/dtu6011.js", global: "DTU6011", node: "require('./src/dtu6011.js')", role: "moteur NF DTU 60.11 P1-1" },
        { fichier: "src/en805.js", global: "EN805", node: "require('./src/en805.js')", role: "moteur NF EN 805 et NF EN 806-2" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"] },
      outils: [...outils().map(publie), ...outilsPage("cvc").map(publie), ...outilsPage("vrd").map(publie)]
    };
  }

  /* ------------------------------------------------------------------ actions de la page
     À partir de ce que la page fournit : reseau(), resultat(), installer(r, disposer) qui
     remplace le réseau affiché (et le dispose) et rend le nombre de coudes ajoutés, pret(),
     affaire(champs), note() qui rend la NoteB27, cle (stockage local), versionTrace. */
  function actionsPage(volet, page) {
    const completer = volet === "vrd" ? completerVRD : completerCVC, resumer = volet === "vrd" ? resumeVRD : resumeCVC;
    const AVANT = page.cle + "_avant_ia";
    const courant = c => { const res = page.resultat(); return res ? resumer(page.reseau(), res, c || { erreurs: [], ajouts: [] }) : null; };
    const sansXY = r => r.noeuds.some(n => n.x == null || n.y == null || !isFinite(Number(n.x)) || !isFinite(Number(n.y)));
    const garder = () => { try { localStorage.setItem(AVANT, JSON.stringify(page.reseau())); } catch (e) { /* stockage indisponible */ } };
    return {
      lire: () => ({ reseau: copie(page.reseau()), resume: courant() }),
      charger: ({ reseau } = {}) => {
        if (!reseau || typeof reseau !== "object") return { ok: false, erreurs: ["reseau manquant."] };
        const c = completer(reseau);
        if (c.erreurs.length) return { ok: false, erreurs: c.erreurs, completions: c.ajouts };
        const r = c.reseau, disposer = sansXY(r);
        if (!disposer && r.trace == null) r.trace = page.versionTrace;
        garder();
        const coudes = page.installer(r, disposer) || 0;
        return { ok: true, ...(disposer ? { disposition: "automatique" } : {}),
          ...(coudes ? { coudes_ajoutes: coudes, remarque: `${coudes} coude${coudes > 1 ? "s" : ""} ajouté${coudes > 1 ? "s" : ""} au tracé : tronçon${coudes > 1 ? "s" : ""} de longueur nulle, sans effet sur le calcul.` } : {}),
          resume: courant(c) };
      },
      restaurer: () => {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(AVANT) || "null"); } catch (e) { r = null; }
        if (!r || !Array.isArray(r.noeuds)) return { ok: false, erreurs: ["Aucun réseau à restaurer."] };
        garder();   // le réseau remplacé devient à son tour récupérable
        page.installer(r, false);
        return { ok: true, resume: courant() };
      },
      note: (o = {}) => {
        if (!page.pret()) return { ok: false, erreurs: ["Rien à mettre dans la note : chargez d'abord un réseau relié au compteur ou au branchement."] };
        if (o.affaire && typeof o.affaire === "object") page.affaire(o.affaire);
        const n = page.note(), html = n.html(), sortie = o.sortie || "ouvrir";
        const fichier = ((n.numero ? "NDC " + n.numero + " - " : "") + n.titre + " - IND " + ((n.a && n.a.indice) || "0") + ".html").replace(/[\\/:*?"<>|]+/g, "_");
        if (sortie === "ouvrir") n.ouvrir();
        else if (sortie === "telecharger") {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = fichier;
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        return { ok: true, sortie, titre: n.titre, fichier, octets: html.length, sommaire: (n.toc || []).map(t => t[2]), ...(sortie === "html" ? { html } : {}) };
      }
    };
  }

  /* ------------------------------------------------------------------ dans la page
     Pose window.B27 (même interface sur toutes les calculettes B27) et déclare les outils en
     WebMCP quand le navigateur le propose (document.modelContext, ou navigator.modelContext des
     premières versions de Chrome et Edge). page : ce que fournit la page (voir actionsPage). */
  function brancherPage(volet, page) {
    const actions = actionsPage(volet, page);
    const communs = outils().filter(o => o.lieu === "partout" && (o.name === "eau_froide_catalogue" || o.name.startsWith(`eau_froide_${volet}_`)));
    const propres = outilsPage(volet).map(o => ({ ...o, executer: actions[o.name.replace(`eau_froide_${volet}_`, "")] }));
    const liste = [...communs, ...propres];
    const parNom = Object.fromEntries(liste.map(o => [o.name, o]));
    const appeler = async (nom, entree) => {
      const o = parNom[nom];
      if (!o) throw new Error(`Outil ${nom} inconnu ici. Outils de la page : ${liste.map(x => x.name).join(", ")}.`);
      return o.executer(entree || {});
    };
    const calc = volet === "vrd" ? calculerVRD : calculerCVC;
    racine.B27 = {
      convention: CONVENTION, outil: OUTIL, volet,
      aide: `Calculette ${volet.toUpperCase()} pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple(), B27.calculer(reseau), B27.charger(reseau), B27.lire(), B27.note(). Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      decrire: description,
      outils: () => liste.map(publie),
      appeler,
      catalogue,
      exemple: volet === "vrd" ? exempleVRD : exempleCVC,
      calculer: reseau => calc(reseau).resume,
      lire: () => actions.lire({}),
      charger: reseau => actions.charger({ reseau }),
      restaurer: () => actions.restaurer({}),
      note: (options) => actions.note(options || {})
    };
    const mc = (typeof document !== "undefined" && document.modelContext) || (typeof navigator !== "undefined" && navigator.modelContext);
    let declares = 0;
    if (mc && typeof mc.registerTool === "function") for (const o of liste) {
      try {
        mc.registerTool({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema,
          annotations: { readOnlyHint: o.lecture }, execute: async entree => appeler(o.name, entree) });
        declares++;
      } catch (e) { /* outil déjà déclaré, ou interface différente : window.B27 reste disponible */ }
    }
    racine.B27.webmcp = declares;
    return racine.B27;
  }

  const API = { CONVENTION, OUTIL, schemaCVC, schemaVRD, completerCVC, completerVRD, deriverEmplacements, resumeCVC, resumeVRD, calculerCVC, calculerVRD,
    exempleCVC, exempleVRD, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);
