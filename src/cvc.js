/* Calculette Eau froide, volet CVC : la page. Relie le synoptique (src/synoptique.js), le
   moteur (src/dtu6011.js) et les panneaux. Le calcul se refait à chaque modification. */
(function () {
  "use strict";
  const D = window.DTU6011, fmt = D.fmt;
  const CLE = "calculette_ef_cvc";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const H = Synoptique.HAUTEUR_NIVEAU;
  const yNiv = i => -(i * H + H / 2);

  /* ---------------- modèle */
  function vierge() {
    return {
      projet: "",
      parametres: { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 10, usage: "habitation", continu: false,
        etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
      noeuds: [{ id: "C", nom: "Compteur", type: "source", etage: 0, hauteur: 0, x: 0, y: yNiv(0) }],
      troncons: [], trace: Synoptique.VERSION_TRACE
    };
  }
  const LOGT = { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1 };
  const SANIT = { lavabo: 2, wccollectif: 2 };
  // Mots employés selon le type de bâtiment : un logement en habitation, un bloc sanitaire ailleurs
  const LIB = () => reseau.parametres.usage === "habitation"
    ? { un: "logement", Un: "Logement", bouton: "En logement", titre: "Logement ou groupe d'appareils", local: "Logement ou local", entree: "à l'entrée de chaque logement" }
    : { un: "bloc sanitaire", Un: "Bloc sanitaire", bouton: "En bloc sanitaire", titre: "Bloc sanitaire ou groupe d'appareils", local: "Local", entree: "à chaque groupe d'appareils" };
  function libelles() {
    const l = LIB();
    syn.o.nomGroupe = l.un;
    const b = document.querySelector('.outils [data-action="groupe"]');
    if (b) { b.querySelector(".lib").textContent = l.bouton; b.dataset.titre = `Transforme le nœud en bout de ligne sélectionné en ${l.un} (groupe d'appareils)`; }
  }

  /* Bâtiments : un nœud peut marquer l'entrée d'un bâtiment ; tout ce qu'il dessert en fait
     partie (jusqu'à l'entrée d'un autre bâtiment). */
  const APP_N = k => `${k} appareil${k > 1 ? "s" : ""}`;
  const compteurs = () => reseau.noeuds.filter(n => n.type === "source");
  // Compteurs qui ont un débit, avec leur résultat
  const cpts = () => resultat ? compteurs().map(n => ({ n, d: resultat.sources[n.id] })).filter(x => x.d) : [];
  function batiments() {
    const out = [];
    // Plusieurs compteurs : chacun est un point de livraison, encadré avec tout ce qu'il dessert
    if (compteurs().length > 1) for (const s of compteurs()) {
      const ids = [], pile = [s.id], vus = new Set();
      while (pile.length) { const id = pile.pop(); if (vus.has(id)) continue; vus.add(id); ids.push(id); for (const t of reseau.troncons) if (t.de === id) pile.push(t.vers); }
      out.push({ nom: s.nom || "Compteur", id: s.id, ids, compteur: true });
    }
    for (const e of reseau.noeuds.filter(n => n.type === "noeud" && n.batiment)) {
      const ids = [], vus = new Set(), pile = [e.id];
      while (pile.length) {
        const id = pile.pop(); if (vus.has(id)) continue; vus.add(id); ids.push(id);
        for (const t of reseau.troncons) if (t.de === id) { const v = reseau.noeuds.find(x => x.id === t.vers); if (v && !(v.type === "noeud" && v.batiment)) pile.push(v.id); }
      }
      out.push({ nom: e.batiment, id: e.id, ids });
    }
    return out;
  }
  function batimentDe(id) { const bs = batiments(), b = bs.find(x => !x.compteur && x.ids.includes(id)) || bs.find(x => x.ids.includes(id)); return b ? b.nom : ""; }
  function nomBatimentLibre() {
    const pris = new Set(reseau.noeuds.map(n => n.batiment).filter(Boolean));
    for (let i = 0; i < 26; i++) { const nom = "Bâtiment " + String.fromCharCode(65 + i); if (!pris.has(nom)) return nom; }
    return "Bâtiment";
  }
  function exemple() {
    const r = vierge();
    r.projet = "Exemple, petit collectif R+3";
    r.parametres.etages = [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }, { nom: "R+3", altitude: 9 }];
    r.noeuds.push({ id: "N1", nom: "Pied de colonne", type: "noeud", etage: 0, hauteur: 0, x: 220, y: yNiv(0) });
    const lgt = (id, et, nom, app, nb, x) => ({ id, nom, type: "groupe", etage: et, hauteur: 0, nombre: nb, logement: true, appareils: { ...app }, x, y: yNiv(et) });
    // (point d'arrivée de chaque logement : sa boîte part au-delà, dans le sens du trait)
    for (let et = 1; et <= 3; et++) r.noeuds.push({ id: "N" + (et + 1), nom: "", type: "noeud", etage: et, hauteur: 0, x: 220, y: yNiv(et) });
    r.troncons = [
      { id: "T1", de: "C", vers: "N1", longueur: 12, emplacement: "distribution" },
      { id: "T2", de: "N1", vers: "N2", longueur: 3, emplacement: "colonne" },
      { id: "T3", de: "N2", vers: "N3", longueur: 3, emplacement: "colonne" },
      { id: "T4", de: "N3", vers: "N4", longueur: 3, emplacement: "colonne" }
    ];
    const T3 = { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1, lavevaisselle: 1 };
    const T4 = { evier: 1, lavabo: 2, baignoire: 1, douche: 1, wc: 2, lavelinge: 1, lavevaisselle: 1 };
    let n = 5, t = 5;
    for (let et = 1; et <= 3; et++) {
      const amont = "N" + (et + 1);
      r.noeuds.push(lgt("N" + n, et, "T3", T3, 2, 120));
      r.troncons.push({ id: "T" + t++, de: amont, vers: "N" + n++, longueur: 6, emplacement: "distribution" });
      r.noeuds.push(lgt("N" + n, et, "T4", T4, 1, 320));
      r.troncons.push({ id: "T" + t++, de: amont, vers: "N" + n++, longueur: 8, emplacement: "distribution" });
    }
    return r;
  }

  let reseau = charger() || vierge();
  let resultat = null;

  function charger() {
    try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function memoriser() {
    try { localStorage.setItem(CLE, JSON.stringify(reseau)); } catch (e) { /* stockage indisponible */ }
  }

  /* ---------------- synoptique */
  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    modifie: () => { recalculer(); },
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideMode"),
    nomGroupe: "logement",
    zones: () => batiments(),
    pictogramme: n => APPAREILS_SVG.TRACES[Object.keys(n.appareils || {}).find(k => Number(n.appareils[k]) > 0)] || "",
    message,
    resume: n => {
      const parts = [];
      for (const a of D.APPAREILS) { const nb = Number((n.appareils || {})[a.id]) || 0; if (nb) parts.push((nb > 1 ? nb + " " : "") + a.court); }
      return parts.join(" ") || "aucun appareil";
    },
    nouveauGroupe: n => {
      if (n.seul) { Object.assign(n, { nom: D.APP.lavabo.nom, nombre: 1, logement: false, appareils: { lavabo: 1 } }); return; }
      const nb = reseau.noeuds.filter(x => x.type === "groupe" && !x.seul).length;
      const hab = reseau.parametres.usage === "habitation";
      Object.assign(n, { nom: LIB().Un + " " + nb, nombre: n.nombre || 1, logement: n.logement ?? hab, appareils: n.appareils || (hab ? { ...LOGT } : { ...SANIT }) });
    },
    nouveauTroncon: (t, a, b) => {
      const dz = Math.abs(D.altitude(reseau, a) - D.altitude(reseau, b));
      t.longueur = dz > 0 ? Math.round(dz * 10) / 10 : 5;
      t.emplacement = dz > 0 ? "colonne" : "distribution";
    },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r || r.vide) return { lignes: [t.id], niveau: null };
      const niveau = alerteDe(t.id) || "ok";
      const l1 = `${t.id}  ${r.tube ? "Ø " + r.tube : "hors tableau"}`;
      const l2 = `${fmt(r.q, 2)} l/s${r.v != null ? "  " + fmt(r.v, 2) + " m/s" : ""}`;
      return { lignes: [l1, l2], niveau };
    },
    critique: () => affichage === "critique" && resultat && resultat.critique
      ? { troncons: new Set(resultat.critique.etapes.map(e => e.troncon)), noeud: resultat.critique.noeud } : null,
    etatNoeud: n => {
      const r = resultat && resultat.noeuds[n.id];
      if (!r || n.type === "noeud") return null;
      return { niveau: alerteDe(n.id), texte: `${fmt(r.p, 2)} bar` };
    }
  });

  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id);
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.length) return "moyenne";
    return null;
  }

  /* ---------------- calcul et affichage */
  function recalculer(sauver = true) {
    // L'emplacement découle du tracé : un tronçon qui change de niveau est une colonne.
    const parId = Object.fromEntries(reseau.noeuds.map(n => [n.id, n]));
    for (const t of reseau.troncons) {
      const a = parId[t.de], b = parId[t.vers];
      if (a && b) t.emplacement = (a.etage || 0) !== (b.etage || 0) ? "colonne" : "distribution";
    }
    resultat = D.calculer(reseau);
    libelles();
    syn.dessiner();
    majVueBat();
    resultats();
    resultatSelection();
    if (sauver) memoriser();
  }

  // Une ligne par bâtiment : appareils, débit de pointe à son entrée, tube, pression la plus basse
  function lignesBat() {
    const r = resultat;
    return batiments().map(b => {
      // compteur : son débit de pointe, et le tube de départ s'il n'en part qu'un
      const deps = reseau.troncons.filter(x => x.de === b.id), t = b.compteur ? (deps.length === 1 ? deps[0] : null) : reseau.troncons.find(x => x.vers === b.id);
      const x = b.compteur ? Object.assign({}, r.sources[b.id] || { vide: true }, t && r.troncons[t.id] ? { tube: r.troncons[t.id].tube, materiau: r.troncons[t.id].materiau } : { tube: null }) : t && r.troncons[t.id];
      let pmin = null;
      for (const id of b.ids) { const n = reseau.noeuds.find(y => y.id === id), q = r.noeuds[id]; if (n && n.type === "groupe" && q && (pmin == null || q.p < pmin)) pmin = q.p; }
      return [b.nom, x && !x.vide ? String(x.x + x.chasses) : "0", x && !x.vide ? fmt(x.q, 2) : "-", x && !x.vide ? fmt(x.q * 3.6, 2) : "-",
        x && x.tube ? `${D.MATERIAUX[x.materiau].nom} ${x.tube}` : "-", pmin == null ? "-" : fmt(pmin, 2)];
    });
  }
  function majVueBat() {
    const bs = batiments(), s = $("choixBat"), v = s.value;
    $("vueBat").hidden = !bs.length;
    s.innerHTML = `<option value="">Tout le réseau</option>` + bs.map(b => `<option value="${esc(b.id)}">${esc(b.nom)}</option>`).join("");
    if (bs.some(b => b.id === v)) s.value = v;
  }
  $("choixBat").addEventListener("change", e => { const b = batiments().find(x => x.id === e.target.value); syn.cadrer(b ? b.ids : undefined); });

  function chiffre(val, lib) { return `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function nomNoeud(id) { const n = reseau.noeuds.find(x => x.id === id); return n ? (n.nom || n.id) : id; }

  function resultats() {
    const r = resultat, p = reseau.parametres;
    const s = r.source;
    let pire = null;
    for (const [id, n] of Object.entries(r.noeuds)) {
      const nd = reseau.noeuds.find(x => x.id === id);
      if (nd && nd.type === "groupe" && (pire == null || n.p < pire.p)) pire = { ...n, nom: nd.nom };
    }
    const cs = cpts();
    $("chiffres").innerHTML = cs.length > 1
      ? cs.map(c => chiffre(`${fmt(c.d.q, 2)} l/s`, `${esc(c.n.nom || "Compteur")}, soit ${fmt(c.d.q * 3.6, 2)} m³/h`)).join("") +
        chiffre(String(cs.reduce((t, c) => t + c.d.x + c.d.chasses, 0)), "appareils raccordés") +
        chiffre(pire ? `${fmt(pire.p, 2)} bar` : "-", pire ? `pression la plus basse : ${esc(pire.nom)}` : "pression la plus basse")
      : chiffre(s ? `${fmt(s.q, 2)} l/s` : "-", "débit de pointe au compteur") +
      chiffre(s ? `${fmt(s.q * 3.6, 2)} m³/h` : "-", "soit") +
      chiffre(s ? String(s.x + s.chasses) : "-", "appareils raccordés") +
      chiffre(pire ? `${fmt(pire.p, 2)} bar` : "-", pire ? `pression la plus basse : ${esc(pire.nom)}` : "pression la plus basse");

    const lb = lignesBat();
    $("blocBat").hidden = !lb.length;
    $("tabBat").innerHTML = lb.length ? `<thead><tr><th>Compteur ou bâtiment</th><th>Appareils</th><th>Débit de pointe (l/s)</th><th>(m³/h)</th><th>Tube d'alimentation</th><th>Pression la plus basse (bar)</th></tr></thead><tbody>` +
      lb.map(l => `<tr>${l.map((v, j) => `<td${j === 0 || j === 4 ? ' class="g"' : ""}>${esc(v)}</td>`).join("")}</tr>`).join("") + "</tbody>" : "";

    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join("")
      : (reseau.troncons.length ? `<li class="ok">Aucune alerte : vitesses et pressions dans les limites du § 3.1.</li>` : "");

    const simp = p.methode === "simplifiee";
    let h = `<thead><tr><th>Tronçon</th><th>De</th><th>Vers</th><th>Appareils</th><th>Σ q (l/s)</th><th>y</th><th>Chasses</th>
      ${simp ? "<th>Σ Lu</th>" : ""}<th>Q calcul (l/s)</th><th>Matériau</th><th>Tube</th><th>di (mm)</th><th>Règle</th><th>v (m/s)</th><th>j (Pa/m)</th><th>L (m)</th><th>ΔP (mbar)</th></tr></thead><tbody>`;
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      const choisi = syn.sel && syn.sel.type === "troncon" && syn.sel.id === t.id;
      if (!x) { h += `<tr class="clic" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td><td colspan="${simp ? 14 : 13}" class="g vide">non relié au compteur</td></tr>`; continue; }
      const vCl = x.v > D.V_LIMITE ? "haute" : (x.v > x.vCalc ? "moyenne" : "");
      h += `<tr class="clic ${choisi ? "choisi" : ""}" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td>
        <td>${x.x}</td><td>${fmt(x.somme, 2)}</td><td>${x.vide ? "-" : fmt(x.y, 3)}</td><td>${x.chasses ? x.actives + "/" + x.chasses : "-"}</td>
        ${simp ? `<td>${x.luTotal}</td>` : ""}<td><b>${fmt(x.q, 2)}</b></td><td class="g">${esc(D.MATERIAUX[x.materiau].nom)}</td>
        <td class="g">${x.tube ? esc(x.tube) : "-"}</td><td>${x.di ? fmt(x.di, 1) : "-"}</td><td class="g">${esc(x.regle || "")}</td>
        <td class="${vCl}">${fmt(x.v, 2)}</td><td>${fmt(x.j, 0)}</td><td>${fmt(x.longueur, 1)}</td><td>${fmt(x.dp / 100, 0)}</td></tr>`;
    }
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : tracez le réseau sur le synoptique.</td></tr></tbody>`;

    let g = `<thead><tr><th>Élément</th><th>Niveau</th><th>Altitude (m)</th><th>P pointe (bar)</th><th>P statique (bar)</th><th>Contrôle</th></tr></thead><tbody>`;
    for (const n of reseau.noeuds) {
      const x = r.noeuds[n.id];
      if (!x || n.type === "noeud") continue;
      const et = (p.etages[n.etage] || {}).nom || "";
      const ctl = [];
      if (n.type === "groupe" && n.logement && p.usage === "habitation") ctl.push(x.p >= D.P_LOGEMENT_MIN ? "≥ 1 bar" : "< 1 bar");
      if (n.type === "groupe" && x.pStat >= D.P_STAT_MAX) ctl.push("réducteur");
      const cl = alerteDe(n.id) || "";
      g += `<tr class="clic" data-n="${n.id}"><td>${esc(n.nom || n.id)}${n.nombre > 1 ? " (× " + n.nombre + ")" : ""}</td><td class="g">${esc(et)}</td><td>${fmt(x.z, 1)}</td>
        <td class="${cl}">${fmt(x.p, 2)}</td><td>${fmt(x.pStat, 2)}</td><td class="g ${cl}">${ctl.join(", ")}</td></tr>`;
    }
    $("tabNoeuds").innerHTML = g + "</tbody>";
    $("bilan").innerHTML = BILAN.html(r.critique, { vrd: false, nom: nomNoeud, ico: CHARTE.ico });
    $("hypotheses").innerHTML = r.hypotheses.map(t => `<li>${esc(t)}</li>`).join("");

    resumer(s, pire, al);
    $("transmission").innerHTML = cs.length > 1
      ? `Débits de pointe à transmettre au chargé d'affaires VRD, un par point de livraison : ${cs.map(c => `${esc(c.n.nom || "Compteur")} <b>${fmt(c.d.q, 2)} l/s</b> (${fmt(c.d.q * 3.6, 2)} m³/h)`).join(", ")}.`
      : s
      ? `Débit de pointe à transmettre au chargé d'affaires VRD : <b>${fmt(s.q, 2)} l/s</b> (${fmt(s.q * 3.6, 2)} m³/h), au compteur, pour ${s.x + s.chasses} appareils.`
      : "Le débit de pointe apparaît dès qu'un appareil est relié au compteur.";
  }

  /* ---------------- réseau défavorisé : surlignage sur le synoptique, bascule, bilan */
  let affichage = "critique";
  try { affichage = localStorage.getItem("calculette_ef_affichage") || "critique"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "critique"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_ef_affichage", affichage); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  /* Couleurs du synoptique selon l'affichage choisi, et légende sous le dessin. */
  function colorer() {
    const leg = $("legendeSyn");
    if (affichage === "critique" || !resultat) { leg.innerHTML = affichage === "critique" ? `<span class="pastille-leg" style="background:var(--moyenne)"></span>Réseau défavorisé, jusqu'au point le plus défavorisé` : ""; return null; }
    const vt = {}, vn = {};
    let c;
    if (affichage === "materiau") {
      for (const t of reseau.troncons) vt[t.id] = (D.MATERIAUX[t.materiau || reseau.parametres.materiau] || {}).nom;
      c = Synoptique.categories(vt);
    } else if (affichage === "diametre") {
      const di = {};
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.tube) { vt[t.id] = r.tube; di[r.tube] = r.di; } }
      c = Synoptique.gradue(vt, (a, b) => di[a] - di[b]);
    } else if (affichage === "vitesse") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.v != null && !r.vide) vt[t.id] = r.v; }
      c = Synoptique.degrade(vt, v => fmt(v, 2) + " m/s");
    } else {
      for (const t of reseau.troncons) { const r = resultat.noeuds[t.vers]; if (r) vt["T:" + t.id] = r.p; }
      for (const n of reseau.noeuds) { const r = resultat.noeuds[n.id]; if (r && n.type === "groupe") vt["N:" + n.id] = r.p; }
      c = Synoptique.degrade(vt, v => fmt(v, 2) + " bar");
    }
    leg.innerHTML = c.barre ? `<span class="item-leg">${esc(c.barre[0])}<span class="barre-degrade" style="background:${Synoptique.DEGRADE}"></span>${esc(c.barre[1])}</span><span class="vide">du plus faible au plus fort</span>` : c.legende.map(([coul, lib]) => `<span class="item-leg"><span class="pastille-leg" style="background:${coul}"></span>${esc(String(lib))}</span>`).join("") || `<span class="vide">Pas encore de résultat à afficher.</span>`;
    if (affichage !== "pression") return { troncons: c.couleurs, noeuds: {} };
    const t = {}, n = {};
    for (const [k, v] of Object.entries(c.couleurs)) { if (k[0] === "T") t[k.slice(2)] = v; else n[k.slice(2)] = v; }
    return { troncons: t, noeuds: n };
  }
  $("bVoirCritique").addEventListener("click", () => {
    if (affichage !== "critique") { $("affichage").value = "critique"; $("affichage").dispatchEvent(new Event("change")); }
    CHARTE.montrerOnglet("reseau");
  });
  $("bilan").addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t]");
    if (tr) { syn.selectionner({ type: "troncon", id: tr.dataset.t }); CHARTE.montrerOnglet("reseau"); }
  });
  for (const tab of ["tabTroncons", "tabNoeuds"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t], tr[data-n]");
    if (!tr) return;
    syn.selectionner(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
  });

  const DZ = t => { const a = reseau.noeuds.find(x => x.id === t.de), b = reseau.noeuds.find(x => x.id === t.vers); return a && b ? D.altitude(reseau, b) - D.altitude(reseau, a) : 0; };

  /* ---------------- panneau de sélection */
  /* Champ du panneau de sélection, à la charte (.fld) ; l'explication passe dans une bulle (i). */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  // Vignettes des matériaux : un bout de tube ombré, son nom et son tableau
  function grilleMat(val, avecDefaut) {
    const carte = (id, nom, det, choisi, vue) => `<button type="button" class="mat-carte" data-mat="${id}" aria-pressed="${choisi}" title="${esc(nom)}">${MATERIAUX_SVG.rendu(vue, 104, 60)}<span class="mat-nom">${esc(nom)}</span><span class="mat-det">${det}</span></button>`;
    let h = avecDefaut ? carte("", "Par défaut", esc(D.MATERIAUX[reseau.parametres.materiau].nom), val === "", reseau.parametres.materiau) : "";
    for (const [id, m] of Object.entries(D.MATERIAUX)) h += carte(id, m.nom, "tableau " + m.tableau, val === id, id);
    return h;
  }
  function optionsMateriau(val, avecDefaut) {
    let h = avecDefaut ? `<option value="">Par défaut (${esc(D.MATERIAUX[reseau.parametres.materiau].nom)})</option>` : "";
    for (const [id, m] of Object.entries(D.MATERIAUX)) h += `<option value="${id}" ${val === id ? "selected" : ""}>${esc(m.nom)} (tableau ${m.tableau})</option>`;
    return h;
  }
  function blocTroncon(t) {
    const mat = t.materiau || reseau.parametres.materiau;
    let tubes = `<option value="">Automatique</option>`;
    for (const c of D.catalogue(mat)) tubes += `<option value="${c.di}" ${Number(t.diForce) === c.di ? "selected" : ""}>${esc(c.tube)} (di ${fmt(c.di, 1)})</option>`;
    return `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</span></h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.longueur ?? ""}">`) +
      champ("Emplacement", `<div class="valeur-fixe">${t.emplacement === "colonne" ? "Colonne montante, 1,5 m/s" : "Distribution, 2 m/s"}</div>`, "emplacement") +
      champ("Matériau", `<div class="mat-grille">${grilleMat(t.materiau || "", true)}</div>`, null, true) +
      champ("Diamètre", `<select data-t="diForce">${tubes}</select>`, null, true) +
      `</div><div id="selRes"></div></section>`;
  }

  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : outil Tracer, puis partez du compteur et tracez de nœud en nœud, à angle droit ; un clic sur un tronçon y pose un piquage. Un nœud en bout de ligne devient un ${LIB().un} par le bouton "${LIB().bouton}", ou un appareil seul (un WC, un lavabo) par le bouton "Appareil seul". Le bouton "Compteur" ajoute un point de livraison, pour un autre bâtiment. Glisser le bord haut d'un niveau l'agrandit. Suppr efface l'élément, Échap arrête un tracé.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    if (sel.type === "troncon") {
      const t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
      lierTroncon(el, t);
    } else {
      const n = reseau.noeuds.find(x => x.id === sel.id);
      if (!n) { syn.sel = null; return panneau(); }
      const nomEt = (reseau.parametres.etages[n.etage] || {}).nom || "";
      let h = ALERTES + `<section class="sel-bloc"><h3>${n.type === "source" ? (compteurs().length > 1 ? "Compteur, point de livraison" : "Point d'alimentation") : n.type === "groupe" ? (n.seul ? "Appareil seul" : LIB().titre) : n.type === "noeud" && n.batiment ? "Entrée de bâtiment" : "Nœud"} <span class="sel-de">${esc(nomEt)}</span></h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true);
      if (n.type !== "source") h += champ("Type", `<select data-n="type"><option value="groupe" ${n.type === "groupe" ? "selected" : ""}>Appareils</option><option value="noeud" ${n.type === "noeud" ? "selected" : ""}>Nœud</option></select>`);
      h += champ("Hauteur (m)", `<input type="number" step="0.1" data-n="hauteur" value="${n.hauteur || 0}">`, "hauteur");
      if (n.type === "groupe" && !n.seul) h += champ("Nombre", `<input type="number" min="1" step="1" data-n="nombre" value="${n.nombre || 1}">`, "nombre");
      if (n.type === "source" && compteurs().length > 1) {
        const p = reseau.parametres;
        h += champ("Pression en pointe (bar)", `<input type="number" step="0.1" min="0" data-src="pMin" value="${n.pMin ?? ""}" placeholder="${fmt(p.pMin, 2)} (projet)">`, "pmin") +
          champ("Pression statique (bar)", `<input type="number" step="0.1" min="0" data-src="pStat" value="${n.pStat ?? ""}" placeholder="${fmt(p.pStat, 2)} (projet)">`, "pstat");
      }
      if (n.type === "noeud" && n.batiment) h += champ("Nom du bâtiment", `<input type="text" data-batnom value="${esc(n.batiment)}">`, null, true);
      h += `</div>`;
      if (n.type === "noeud") h += `<label class="case" style="margin-top:12px"><input type="checkbox" data-bat ${n.batiment ? "checked" : ""}> <span data-aide="batiment">Entrée de bâtiment</span></label>`;
      if (n.type === "source") h += `<p class="hint">${compteurs().length > 1 ? "Pressions données par le distributeur pour ce point de livraison ; vides, celles de l'onglet Projet et hypothèses s'appliquent." : "Les pressions au compteur se règlent dans l'onglet Projet et hypothèses. Le bouton \"Compteur\" en ajoute un autre, pour un second point de livraison."}</p>`;
      if (n.type === "groupe" && n.seul) {
        const a = D.APPAREILS.find(x => Number((n.appareils || {})[x.id]) > 0);
        h += `</section><section class="sel-bloc"><h3>Appareil</h3>` + (a ? `<div class="app-ligne"><span class="app-ico">${APPAREILS_SVG.svg(a.id, 26)}</span><span class="app-nom">${esc(a.nom)}<br><span class="hint">${fmt(a.q, 2)} l/s${a.lu ? ", " + a.lu + " Lu" : ""}</span></span></div>` : `<p class="hint">Aucun appareil choisi.</p>`) +
          `<button type="button" class="btn sec petit app-ajout" data-bibli data-ico="echange">Changer d'appareil</button>`;
      } else if (n.type === "groupe") {
        const app = n.appareils || {};
        const presents = D.APPAREILS.filter(a => Number(app[a.id]) > 0), absents = D.APPAREILS.filter(a => !(Number(app[a.id]) > 0));
        const total = presents.reduce((s, a) => s + Number(app[a.id]), 0);
        h += (reseau.parametres.usage === "habitation" ? `<label class="case" style="margin-top:12px"><input type="checkbox" data-n="logement" ${n.logement ? "checked" : ""}> <span data-aide="logement">Entrée de logement</span></label>` : "") + `</section>` +
          `<section class="sel-bloc"><h3>Appareils <span class="sel-de">${total} ${n.nombre > 1 ? "par unité" : "en tout"}</span></h3>` +
          (presents.length ? `<div class="app-liste">` + presents.map(a =>
            `<div class="app-ligne"><span class="app-ico">${APPAREILS_SVG.svg(a.id, 22)}</span><span class="app-nom" title="${fmt(a.q, 2)} l/s${a.lu ? ", " + a.lu + " Lu" : ""}">${esc(a.nom)}</span><span class="compteur">` +
            `<button type="button" data-pas="-1" data-id="${a.id}" aria-label="Un ${esc(a.nom)} de moins" data-ico="moins" data-ico-taille="14"></button>` +
            `<input type="number" min="0" step="1" data-app="${a.id}" value="${Number(app[a.id])}" aria-label="${esc(a.nom)}">` +
            `<button type="button" data-pas="1" data-id="${a.id}" aria-label="Un ${esc(a.nom)} de plus" data-ico="plus" data-ico-taille="14"></button></span></div>`).join("") + `</div>`
            : `<p class="hint" style="margin:0">Aucun appareil pour l'instant.</p>`) +
          `<button type="button" class="btn sec petit app-ajout" data-bibli data-ico="plus">Ajouter un appareil</button>`;
      }
      h += `</section>`;
      const t = reseau.troncons.find(x => x.vers === n.id);
      if (t) h += blocTroncon(t);
      if (n.type !== "source" || compteurs().length > 1) h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-src]").forEach(inp => inp.addEventListener("input", () => {
        if (inp.value === "") delete n[inp.dataset.src]; else n[inp.dataset.src] = Number(inp.value) || 0;
        recalculer();
      }));
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (inp.type === "checkbox") n[k] = inp.checked;
        else if (k === "nombre") n.nombre = Math.max(1, Math.round(Number(inp.value) || 1));
        else if (k === "hauteur") n.hauteur = Number(inp.value) || 0;
        else if (k === "type") { if (!syn.transformer(n.id, inp.value)) inp.value = n.type; return; }
        else n[k] = inp.value;
        recalculer();
      }));
      el.querySelectorAll("[data-app]").forEach(inp => inp.addEventListener("input", () => {
        n.appareils = n.appareils || {};
        n.appareils[inp.dataset.app] = Math.max(0, Math.round(Number(inp.value) || 0));
        recalculer();
      }));
      // Un appareil remis à zéro au clavier rejoint les puces quand on quitte le champ
      el.querySelectorAll("[data-app]").forEach(inp => inp.addEventListener("change", () => { if (!n.appareils[inp.dataset.app]) panneauGarde(); }));
      el.querySelectorAll("[data-pas]").forEach(b => b.addEventListener("click", () => {
        n.appareils = n.appareils || {};
        const id = b.dataset.id, v = Math.max(0, (Number(n.appareils[id]) || 0) + Number(b.dataset.pas));
        n.appareils[id] = v;
        recalculer(); panneauGarde();
        const nb = $("panneau").querySelector(`[data-pas="${b.dataset.pas}"][data-id="${id}"]`) || $("panneau").querySelector(`[data-id="${id}"]`);
        if (nb) nb.focus();
      }));
      const cBat = el.querySelector("[data-bat]");
      if (cBat) cBat.addEventListener("change", () => { if (cBat.checked) n.batiment = nomBatimentLibre(); else delete n.batiment; recalculer(); panneauGarde(); });
      const iBat = el.querySelector("[data-batnom]");
      if (iBat) iBat.addEventListener("input", () => { n.batiment = iBat.value.trim() || "Bâtiment"; recalculer(); });
      const bBibli = el.querySelector("[data-bibli]");
      if (bBibli) bBibli.addEventListener("click", () => ouvrirBibli(n));
      if (t) lierTroncon(el, t);
    }
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
  }

  /* ---------------- bibliothèque des appareils (fenêtre) */
  let bibliNoeud = null;
  function ouvrirBibli(n) {
    bibliNoeud = n;
    for (const c of $("dlgAppareilsTitre").childNodes) if (c.nodeType === 3 && c.textContent.trim()) c.textContent = n.seul ? "Choisir " : "Appareils de ";
    $("bibliAide").textContent = n.seul ? "Un clic sur un appareil le choisit et ferme la fenêtre. Débits de base du tableau 1 du NF DTU 60.11 P1-1."
      : "Un clic sur un appareil l'ajoute ; le petit bouton moins en retire un. Le calcul suit en direct. Débits de base du tableau 1 du NF DTU 60.11 P1-1.";
    rendreBibli();
    $("dlgAppareils").showModal();
  }
  function rendreBibli() {
    const n = bibliNoeud, app = n.appareils || {}, simp = reseau.parametres.methode === "simplifiee";
    $("bibliCible").textContent = n.seul ? "l'appareil" : n.nom || n.id;
    $("bibliCorps").innerHTML = APPAREILS_SVG.FAMILLES.map(([fam, ids]) => `<section class="stats-groupe"><h3>${esc(fam)}</h3><div class="bibli-grille">` +
      ids.map(id => D.APPAREILS.find(a => a.id === id)).filter(Boolean).map(a => {
        const v = Number(app[a.id]) || 0;
        return `<div class="app-carte${v ? " pris" : ""}">
          <button type="button" class="app-choix" data-plus-bibli="${a.id}" title="Ajouter : ${esc(a.nom)}">
            <span class="app-ico">${APPAREILS_SVG.rendu(a.id, 120, 100)}</span><span class="app-carte-nom">${esc(a.nom)}</span>
            <span class="app-carte-det">${fmt(a.q, 2)} l/s${simp && a.lu ? ", " + a.lu + " Lu" : ""}</span></button>
          ${v ? `<span class="app-nb" aria-label="${v} dans ce logement">${v}</span><button type="button" class="app-moins" data-moins-bibli="${a.id}" aria-label="Un ${esc(a.nom)} de moins" title="En retirer un">${CHARTE.ico("moins", 12)}</button>` : ""}
        </div>`;
      }).join("") + `</div></section>`).join("");
  }
  function pasBibli(id, pas) {
    const n = bibliNoeud;
    n.appareils = n.appareils || {};
    n.appareils[id] = Math.max(0, (Number(n.appareils[id]) || 0) + pas);
    recalculer(); rendreBibli(); panneauGarde();
    const b = $("bibliCorps").querySelector(`[data-plus-bibli="${id}"]`); if (b) b.focus();
  }
  $("bibliCorps").addEventListener("click", e => {
    const p = e.target.closest("[data-plus-bibli]"), m = e.target.closest("[data-moins-bibli]");
    const n = bibliNoeud;
    if (p && n && n.seul) {
      // appareil seul : l'appareil choisi remplace le précédent, son nom suit s'il n'a pas été changé
      const avant = D.APPAREILS.find(x => Number((n.appareils || {})[x.id]) > 0), a = D.APP[p.dataset.plusBibli];
      if (!n.nom || (avant && n.nom === avant.nom)) n.nom = a.nom;
      n.appareils = { [a.id]: 1 };
      $("dlgAppareils").close(); recalculer(); panneauGarde(); return;
    }
    if (p) pasBibli(p.dataset.plusBibli, 1); else if (m) pasBibli(m.dataset.moinsBibli, -1);
  });
  $("btnBibliFermer").addEventListener("click", () => $("dlgAppareils").close());
  $("btnBibliFin").addEventListener("click", () => $("dlgAppareils").close());

  // Redessine le panneau sans perdre l'endroit où l'on était dans la colonne
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; }

  function lierTroncon(el, t) {
    el.querySelectorAll("[data-mat]").forEach(b => b.addEventListener("click", () => {
      t.materiau = b.dataset.mat || undefined; delete t.diForce; recalculer(); panneauGarde();
    }));
    el.querySelectorAll('[data-t="longueur"]').forEach(inp => inp.addEventListener("change", () => {
      const dz = Math.abs(DZ(t));
      if (dz > 0 && t.longueur + 1e-9 < dz) {
        t.longueur = Math.round(dz * 100) / 100; inp.value = t.longueur;
        message(`Un tronçon ne peut pas être plus court que le dénivelé qu'il franchit : ${fmt(dz, 2)} m.`);
        recalculer();
      }
    }));
    el.querySelectorAll("[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t;
      if (k === "longueur") t.longueur = Math.max(0, Number(inp.value) || 0);
      else if (k === "materiau") return;
      else if (k === "diForce") { if (inp.value) t.diForce = Number(inp.value); else delete t.diForce; }
      else t[k] = inp.value;
      recalculer();
    }));
  }

  function resultatSelection() {
    if (!syn.sel) return;
    let t = null;
    if (syn.sel.type === "troncon") t = reseau.troncons.find(x => x.id === syn.sel.id);
    else t = reseau.troncons.find(x => x.vers === syn.sel.id);
    // Alertes de l'élément choisi, en tête du panneau : on les voit en saisissant
    const ul = $("selAlertes");
    if (ul && resultat) {
      const ids = new Set([syn.sel.id, t && t.id, t && t.vers].filter(Boolean));
      const al = resultat.alertes.filter(a => ids.has(a.cible));
      ul.innerHTML = al.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join("");
      ul.hidden = !al.length;
    }
    const div = $("selRes");
    if (!div) return;
    const x = t && resultat.troncons[t.id];
    if (!x || x.vide) { div.innerHTML = `<p class="vide">Pas encore d'appareil en aval.</p>`; return; }
    const lignes = [
      ["Appareils en aval", `${x.x + x.chasses}${x.chasses ? " dont " + x.chasses + " robinets de chasse" : ""}`],
      ["Somme des débits", `${fmt(x.somme, 2)} l/s`],
      ["Simultanéité y", fmt(x.y, 3)],
      reseau.parametres.methode === "simplifiee" ? ["Unités de charge", `${x.luTotal} Lu (maxi unitaire ${x.luMax})`] : ["Somme des coefficients", fmt(x.sommeCoef, 1)],
      ["Débit de calcul", `<b>${fmt(x.q, 2)} l/s</b>`],
      ["Tube retenu", x.tube ? `<b>${esc(x.tube)}</b> (di ${fmt(x.di, 1)} mm), ${esc(x.regle)}` : "hors tableau"],
      ["Vitesse", `${fmt(x.v, 2)} m/s`],
      ["Perte de charge", `${fmt(x.j, 0)} Pa/m, ${fmt(x.dp / 100, 0)} mbar sur le tronçon`]
    ];
    div.innerHTML = `<dl class="det">${lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  }

  /* ---------------- paramètres et niveaux */
  function parametres() {
    const p = reseau.parametres;
    $("pMateriau").innerHTML = grilleMat(p.materiau, false);
    $("pMethode").value = p.methode; $("pUsage").value = p.usage; $("pContinu").checked = !!p.continu;
    $("pMin").value = p.pMin; $("pStat").value = p.pStat; $("pSing").value = p.singulieres;
    aideMethode();
    niveaux();
  }
  function aideMethode() {
    $("aideMethode").textContent = reseau.parametres.methode === "simplifiee"
      ? "Unités de charge (tableau 3) et diamètres lus dans le tableau du matériau (tableaux 4 à 11), calés sur 2 m/s."
      : "Débits du tableau 1, simultanéité de la figure 4, diamètres à la vitesse du § 3.1 ; figure 1 pour un logement seul.";
  }
  $("pMateriau").addEventListener("click", e => {
    const b = e.target.closest("[data-mat]"); if (!b) return;
    reseau.parametres.materiau = b.dataset.mat; $("pMateriau").innerHTML = grilleMat(b.dataset.mat, false); recalculer(); panneau();
  });
  const lies = { pMethode: "methode", pUsage: "usage", pMin: "pMin", pStat: "pStat", pSing: "singulieres" };
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener(id === "pMin" || id === "pStat" || id === "pSing" ? "input" : "change", e => {
    reseau.parametres[k] = e.target.type === "number" ? Number(e.target.value) || 0 : e.target.value;
    if (k === "methode") aideMethode();
    recalculer(); panneau();
  });
  $("pContinu").addEventListener("change", e => { reseau.parametres.continu = e.target.checked; recalculer(); });

  function niveaux() {
    const et = reseau.parametres.etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" data-k="nom" value="${esc(e.nom)}" aria-label="Nom du niveau"></td>
      <td><input type="number" step="0.1" data-e="${i}" data-k="altitude" value="${e.altitude}" aria-label="Altitude"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input").forEach(inp => inp.addEventListener("input", () => {
      const e = et[Number(inp.dataset.e)];
      e[inp.dataset.k] = inp.dataset.k === "altitude" ? Number(inp.value) || 0 : inp.value;
      recalculer();
    }));
  }
  $("bAjoutEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages, der = et[et.length - 1];
    et.push({ nom: "R+" + et.length, altitude: Math.round(((der ? der.altitude : 0) + 3) * 10) / 10 });
    niveaux(); recalculer(); syn.cadrer();
  });
  $("bRetireEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages;
    if (et.length <= 1) return;
    const i = et.length - 1;
    if (reseau.noeuds.some(n => n.etage === i)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    et.pop(); niveaux(); recalculer(); syn.cadrer();
  });

  /* ---------------- appareil seul et compteurs */
  document.querySelector('.outils [data-action="seul"]').addEventListener("click", () => {
    if (!syn.possibles().seul.ok) return;   // le synoptique a déjà dit pourquoi
    const n = reseau.noeuds.find(x => x.id === syn.sel.id);
    n.seul = true;
    if (!syn.transformer(n.id, "groupe")) { delete n.seul; return; }
    ouvrirBibli(n);
  });
  document.querySelector('.outils [data-action="compteur"]').addEventListener("click", () => {
    const cs = compteurs();
    if (cs.length === 1 && (cs[0].nom || "Compteur") === "Compteur") cs[0].nom = "Compteur A";
    let x = 0;
    for (const n of reseau.noeuds) x = Math.max(x, syn.emprise(n).x1);
    const lettre = String.fromCharCode(65 + Math.min(25, cs.length));
    const n = { id: syn.nouvelId("N", reseau.noeuds), nom: "Compteur " + lettre, type: "source", etage: 0, hauteur: 0, x: Math.round((x + 160) / 10) * 10, y: syn.yNiveau(0) };
    reseau.noeuds.push(n);
    syn.sel = { type: "noeud", id: n.id };
    recalculer(); panneau(); syn.cadrer();
    message(`${n.nom} ajouté à droite du réseau : tracez depuis lui le réseau qu'il dessert.`);
  });

  /* ---------------- modes et fichiers */
  $("bCadrer").addEventListener("click", () => { $("choixBat").value = ""; syn.cadrer(); });

  function remplacer(r) {
    reseau = r; syn.normaliser(); syn.sel = null; { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
    initAffaire();
    parametres(); recalculer(); panneau();
    if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false;
  }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  $("bExemple").addEventListener("click", () => { if (!reseau.troncons.length || confirm("Remplacer le réseau en cours par l'exemple ?")) remplacer(exemple()); });
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "calculette-eau-froide-cvc 1", ...reseau }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (reseau.projet || "reseau").replace(/[\\/:*?"<>|]+/g, "_") + " - eau froide CVC.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (!r.parametres || !Array.isArray(r.noeuds) || !Array.isArray(r.troncons)) throw new Error();
      delete r.format; remplacer(r);
    } catch (err) { message("Ce fichier n'est pas un réseau de la calculette."); }
  });
  $("bCopierVRD").addEventListener("click", async () => {
    const s = resultat && resultat.source, cs = cpts();
    if (!s && !cs.length) { message("Pas encore de débit de pointe."); return; }
    const meth = `NF DTU 60.11 P1-1 (août 2013), ${reseau.parametres.methode === "simplifiee" ? "méthode simplifiée (§ 3.3)" : "méthode générale (§ 3.2)"}`;
    if (cs.length > 1) {
      const sous = lignesBat().filter((l, i) => !batiments()[i].compteur);
      const texte = `${reseau.projet ? reseau.projet + " : " : ""}débits de pointe eau froide, un par point de livraison, ${meth}.\n` +
        cs.map(c => `- ${c.n.nom || "Compteur"} : ${fmt(c.d.q, 2)} l/s (${fmt(c.d.q * 3.6, 2)} m³/h), ${APP_N(c.d.x + c.d.chasses)}`).join("\n") +
        (sous.length ? "\n" + sous.map(l => `- dont ${l[0]} : ${l[2]} l/s (${l[3]} m³/h), ${l[1]} appareils`).join("\n") : "");
      try { await navigator.clipboard.writeText(texte); message("Débits de pointe copiés, un par compteur : à transmettre au chargé d'affaires VRD."); }
      catch (e) { prompt("Copier ce texte :", texte); }
      return;
    }
    let texte = `${reseau.projet ? reseau.projet + " : " : ""}débit de pointe eau froide au compteur ${fmt(s.q, 2)} l/s (${fmt(s.q * 3.6, 2)} m³/h), ${s.x + s.chasses} appareils, NF DTU 60.11 P1-1 (août 2013), ${reseau.parametres.methode === "simplifiee" ? "méthode simplifiée (§ 3.3)" : "méthode générale (§ 3.2)"}.`;
    const lb = lignesBat();
    if (lb.length) texte += "\n" + lb.map(l => `- ${l[0]} : ${l[2]} l/s (${l[3]} m³/h), ${l[1]} appareils`).join("\n");
    try { await navigator.clipboard.writeText(texte); message("Débit de pointe copié : à transmettre au chargé d'affaires VRD."); }
    catch (e) { prompt("Copier ce texte :", texte); }
  });

  /* ---------------- note de calcul */
  const NB = window.NOTE_B27;
  function initAffaire() {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    if (!reseau.affaire.projet && reseau.projet) reseau.affaire.projet = reseau.projet;
    const change = k => { if (k === "projet") reseau.projet = reseau.affaire.projet; memoriser(); };
    NB.formulaireAffaire($("formAffaire"), reseau.affaire, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), reseau.affaire, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
  }
  function noteCVC() {
    const r = resultat, p = reseau.parametres, s = r.source, a = reseau.affaire;
    const n = new NoteB27(a, "Réseau d'eau froide sanitaire", "eau froide");
    const simp = p.methode === "simplifiee";
    let pire = null;
    for (const nd of reseau.noeuds) { const x = r.noeuds[nd.id]; if (nd.type === "groupe" && x && (!pire || x.p < pire.p)) pire = { p: x.p, nom: nd.nom }; }

    n.titre1("Objet");
    n.para("La présente note dimensionne les canalisations d'eau froide intérieures de l'opération, du compteur jusqu'aux appareils : débits de calcul, diamètres, vitesses et pressions. Elle donne le débit de pointe transmis au lot VRD pour le dimensionnement du réseau extérieur.");
    const cs = cpts();
    if (cs.length > 1) n.chiffresCles([...cs.slice(0, 2).map(c => [fmt(c.d.q, 2), "l/s", "débit de pointe, " + (c.n.nom || "compteur")]), [String(cs.reduce((t, c) => t + c.d.x + c.d.chasses, 0)), "", "appareils raccordés"], [pire ? fmt(pire.p, 2) : "-", "bar", pire ? "pression la plus basse : " + pire.nom : "pression la plus basse"]]);
    else if (s) n.chiffresCles([[fmt(s.q, 2), "l/s", "débit de pointe au compteur"], [fmt(s.q * 3.6, 2), "m³/h", "débit de pointe"], [String(s.x + s.chasses), "", "appareils raccordés"], [pire ? fmt(pire.p, 2) : "-", "bar", pire ? "pression la plus basse : " + pire.nom : "pression la plus basse"]]);

    n.titre1("Hypothèses et méthode");
    n.titre2("Texte de référence");
    n.para("NF DTU 60.11 P1-1 (août 2013), règles de calcul des installations de plomberie sanitaire, réseaux d'alimentation d'eau froide. Il vise les installations intérieures des bâtiments d'habitation et de bureaux (§ 1).");
    if (p.usage === "autre") n.encadre("Le bâtiment sort du domaine du NF DTU 60.11 P1-1 (§ 1 et § 3.1, note 4) : la méthode est appliquée par analogie et les résultats sont à confirmer.", "Domaine", "info");
    n.titre2("Données d'entrée");
    n.tableau(["Donnée", "Valeur", "Origine"], [
      ["Pression disponible au compteur, heure de pointe", fmt(p.pMin, 2) + " bar", "donnée du distributeur ou hypothèse"],
      ["Pression statique au compteur", fmt(p.pStat, 2) + " bar", "donnée du distributeur ou hypothèse"],
      ["Matériau par défaut", D.MATERIAUX[p.materiau].nom, "choix du projet"],
      ["Pertes de charge singulières", fmt(p.singulieres, 0) + " % des pertes linéaires", "hypothèse, le DTU ne fixe pas de valeur"],
      ["Type de bâtiment", { habitation: "Habitation", bureaux: "Bureaux", autre: "Autre" }[p.usage], "programme"]
    ], { largeurs: [42, 26, 32] });
    if (compteurs().length > 1) n.tableau(["Compteur, point de livraison", "Pression en pointe (bar)", "Pression statique (bar)"],
      compteurs().map(c => [c.nom || "Compteur", fmt(c.pMin ?? p.pMin, 2), fmt(c.pStat ?? p.pStat, 2)]), { droite: [1, 2], largeurs: [50, 25, 25], legende: "Pressions propres à chaque point de livraison ; à défaut, celles du tableau précédent." });
    n.tableau(["Niveau", "Altitude du plancher (m)"], p.etages.map(e => [e.nom, fmt(e.altitude, 2)]).reverse(), { droite: [1], largeurs: [50, 50] });
    n.titre2("Méthode");
    if (!simp) {
      n.puces([
        "Débits de calcul des appareils selon le tableau 1 du DTU (§ 3.2.1.1).",
        "Parties collectives : somme des débits multipliée par le coefficient de simultanéité y = 0,8 / √(x - 1), x étant le nombre d'appareils (§ 3.2.2, figure 4) ; une seule machine à laver comptée ; robinets de chasse comptés à part selon leur nombre.",
        "Installation individuelle (un seul logement en aval, somme des coefficients du tableau 2 au plus égale à 15) : diamètre intérieur minimal lu sur la figure 1 (§ 3.2.1.2).",
        "Diamètres choisis pour une vitesse de 2 m/s en distribution et de 1,5 m/s en colonne montante ; vitesse obtenue inférieure à 2 m/s majorée de 10 % (§ 3.1).",
        "Pertes de charge linéaires par la formule approchée de Colebrook du § 3.2.1.3 (rugosité 0,1 mm) : j = 6 × V^1,848 / D^1,279, j en Pa/m.",
        "Pressions : au moins 1 bar à l'entrée de chaque logement d'un immeuble collectif d'habitation, pression statique sous 4 bar au point de puisage, sinon réducteur de pression (§ 3.1)."
      ]);
    } else {
      n.puces([
        "Méthode simplifiée du § 3.3 : unités de charge des appareils (tableau 3), cumulées depuis le dernier point de puisage (§ 3.3.2).",
        "Diamètres lus dans le tableau du matériau (tableaux 4 à 11), qui tiennent compte de la simultanéité et d'une vitesse de 2 m/s.",
        "Méthode employée sous réserve que les débits de puisage restent inférieurs à ceux du tableau 1 et que l'utilisation de l'eau ne soit pas continue (§ 3.3.1).",
        "Pression en point haut vérifiée avec le débit de la méthode générale (tableau 1 et § 3.2.2) et la perte de charge du § 3.2.1.3."
      ]);
    }
    const hyp = r.hypotheses.map(NB.remis);
    if (hyp.length) { n.titre2("Hypothèses de calcul"); n.puces(hyp); }

    n.titre1("Appareils raccordés", true);
    {
      // Quadrillage : une colonne par appareil présent quelque part, le nombre dans la case, case grisée sinon
      const bats = batiments(), ordreBat = id => bats.findIndex(b => b.ids.includes(id));
      const groupes = reseau.noeuds.filter(x => x.type === "groupe").sort((a, b) => ordreBat(a.id) - ordreBat(b.id) || (b.etage || 0) - (a.etage || 0));
      const types = D.APPAREILS.filter(a => groupes.some(g => Number((g.appareils || {})[a.id]) > 0));
      const ident = groupes.some(g => (Number(g.nombre) || 1) > 1), avecBat = bats.length > 0;
      const tete = [...(avecBat ? ["Bâtiment"] : []), LIB().local, "Niveau", ...(ident ? ["Identiques"] : []), ...types.map(a => a.court), "Σ q (l/s)", simp ? "Σ Lu" : "Σ coef."];
      const k0 = (avecBat ? 1 : 0) + 2 + (ident ? 1 : 0);
      const lignes = groupes.map(g => {
        const app = g.appareils || {};
        const sq = types.reduce((t, x) => t + x.q * (Number(app[x.id]) || 0), 0);
        const lu = types.reduce((t, x) => t + (x.lu || 0) * (Number(app[x.id]) || 0), 0);
        const co = types.reduce((t, x) => t + (x.coef || 0) * (Number(app[x.id]) || 0), 0);
        return [...(avecBat ? [batimentDe(g.id)] : []), g.nom, (p.etages[g.etage] || {}).nom || "", ...(ident ? [String(Number(g.nombre) || 1)] : []),
          ...types.map(a => Number(app[a.id]) > 0 ? String(app[a.id]) : ""), fmt(sq, 2), simp ? String(lu) : fmt(co, 1)];
      });
      const fixes = [...(avecBat ? [12] : []), 16, 9, ...(ident ? [10] : [])], fin = [9, 8];
      const reste = 100 - fixes.reduce((s, x) => s + x, 0) - fin.reduce((s, x) => s + x, 0);
      const centre = types.map((_, i) => k0 + i).concat(ident ? [k0 - 1] : []);
      n.tableau(tete, lignes, { centre, creux: true, droite: [k0 + types.length, k0 + types.length + 1],
        largeurs: [...fixes, ...types.map(() => reste / Math.max(1, types.length)), ...fin],
        legende: types.map(a => `${a.court} : ${a.nom.replace(/^([A-ZÉ])(?=[a-zé])/, c => c.toLowerCase())}`).join(" ; ") + ". " + (ident ? `Identiques : nombre de ${LIB().un}s identiques desservis au même point, les appareils étant donnés pour un seul. ` : "") + "Σ q : somme des débits du tableau 1 pour une unité ; " + (simp ? "Σ Lu : unités de charge du tableau 3." : "Σ coef. : coefficients du tableau 2.") });
    }

    n.titre1("Synoptique");
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), `Synoptique du réseau : tronçon, diamètre, débit de calcul et vitesse ; pression au débit de pointe ${LIB().entree}.`);

    n.titre1("Résultats", true);
    n.titre2("Tronçons");
    const lignesT = reseau.troncons.map(t => [t, r.troncons[t.id]]).filter(([, x]) => x && !x.vide).map(([t, x]) => [
      t.id, `${nomNoeud(t.de)} vers ${nomNoeud(t.vers)}`, String(x.x + x.chasses), simp ? String(x.luTotal) : fmt(x.y, 3), fmt(x.q, 2),
      x.tube ? `${D.MATERIAUX[x.materiau].nom} ${x.tube}` : "hors tableau", fmt(x.di, 1), fmt(x.v, 2), fmt(x.longueur, 1), fmt(x.dp / 100, 0)]);
    n.tableau(["Tronçon", "De, vers", "App.", simp ? "Σ Lu" : "y", "Q (l/s)", "Tube", "di (mm)", "v (m/s)", "L (m)", "ΔP (mbar)"], lignesT,
      { droite: [2, 3, 4, 6, 7, 8, 9], largeurs: [8, 22, 6, 7, 8, 18, 8, 8, 7, 8], legende: "App. : appareils en aval ; Q : débit de calcul ; ΔP : pertes linéaires et singulières du tronçon." });
    const lb = lignesBat();
    if (lb.length) {
      n.titre2(compteurs().length > 1 ? "Points de livraison et bâtiments" : "Bâtiments");
      n.tableau(["Compteur ou bâtiment", "Appareils", "Q pointe (l/s)", "Q pointe (m³/h)", "Tube d'alimentation", "P mini (bar)"], lb, { droite: [1, 2, 3, 5], largeurs: [20, 12, 15, 15, 23, 15], legende: "Débit de pointe à l'entrée de chaque bâtiment ; pression la plus basse à l'heure de pointe parmi ses groupes d'appareils." });
    }
    n.titre2("Pressions");
    const lignesN = reseau.noeuds.filter(x => x.type === "groupe" && r.noeuds[x.id]).map(g => {
      const x = r.noeuds[g.id];
      const ctl = [];
      if (g.logement && p.usage === "habitation") ctl.push(x.p >= D.P_LOGEMENT_MIN ? "≥ 1 bar" : "**< 1 bar**");
      if (x.pStat >= D.P_STAT_MAX) ctl.push("**réducteur**");
      return [g.nom, (p.etages[g.etage] || {}).nom || "", fmt(x.z, 1), fmt(x.p, 2), fmt(x.pStat, 2), ctl.join(", ")];
    });
    n.tableau([LIB().local, "Niveau", "Altitude (m)", "P pointe (bar)", "P statique (bar)", "Contrôle (§ 3.1)"], lignesN, { droite: [2, 3, 4], largeurs: [22, 12, 13, 15, 15, 23] });
    BILAN.note(n, r.critique, { vrd: false, nom: nomNoeud });
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Conclusion");
    if (cs.length > 1) n.encadre(`débits de pointe d'eau froide, un par point de livraison : ${cs.map(c => `${c.n.nom || "compteur"} **${fmt(c.d.q, 2)} l/s** (${fmt(c.d.q * 3.6, 2)} m³/h, ${APP_N(c.d.x + c.d.chasses)})`).join(" ; ")}, transmis au lot VRD pour le dimensionnement des branchements et du réseau extérieur.` + (al.length ? "" : " Les vitesses et les pressions respectent le § 3.1 du NF DTU 60.11 P1-1."), "Retenu", "ok");
    else if (s) n.encadre(`débit de pointe d'eau froide au compteur de **${fmt(s.q, 2)} l/s** (${fmt(s.q * 3.6, 2)} m³/h) pour ${s.x + s.chasses} appareils, transmis au lot VRD pour le dimensionnement du branchement et du réseau extérieur.` + (al.length ? "" : " Les vitesses et les pressions respectent le § 3.1 du NF DTU 60.11 P1-1."), "Retenu", "ok");
    return n;
  }
  $("bNote").addEventListener("click", () => { if (!resultat || !reseau.troncons.length) { message("Rien à mettre dans la note : saisissez d'abord le réseau."); return; } noteCVC().ouvrir(); });

  /* ---------------- charte des outils B27 : pastilles, synthèse, à propos, aides */
  function resumer(s, pire, al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    const cs = cpts();
    if (cs.length > 1) p.push({ etat: "ok", ico: "goutte", texte: cs.map(c => fmt(c.d.q, 2)).join(" / ") + " l/s", titre: "Débits de pointe : " + cs.map(c => `${c.n.nom} ${fmt(c.d.q, 2)} l/s`).join(", ") });
    else p.push(s ? { etat: "ok", ico: "goutte", texte: `${fmt(s.q, 2)} l/s`, titre: "Débit de pointe au compteur" } : { etat: "attente", ico: "goutte", texte: "Débit de pointe", titre: "Pas encore d'appareil relié au compteur", onglet: "reseau" });
    if (pire) p.push({ etat: nH ? "ko" : "ok", ico: "jauge", texte: `${fmt(pire.p, 2)} bar mini`, titre: "Pression la plus basse : " + pire.nom });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }

  function synthese() {
    const r = resultat, p = reseau.parametres, s = r && r.source, a = reseau.affaire || {};
    const L = [];
    L.push(`Eau froide sanitaire, distribution intérieure${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}`);
    L.push(`Méthode ${p.methode === "simplifiee" ? "simplifiée (§ 3.3)" : "générale (§ 3.2)"} du NF DTU 60.11 P1-1 (août 2013), matériau par défaut ${D.MATERIAUX[p.materiau].nom}.`);
    L.push(`Pression au compteur : ${fmt(p.pMin, 2)} bar à l'heure de pointe, ${fmt(p.pStat, 2)} bar statique ; pertes singulières ${fmt(p.singulieres, 0)} %.`);
    L.push("");
    if (!s) { L.push("Pas encore d'appareil relié au compteur."); return L.join("\n"); }
    const cs = cpts();
    if (cs.length > 1) { L.push("Débits de pointe, un par point de livraison :"); cs.forEach(c => L.push(`- ${c.n.nom || "Compteur"} : ${fmt(c.d.q, 2)} l/s (${fmt(c.d.q * 3.6, 2)} m³/h), ${APP_N(c.d.x + c.d.chasses)}`)); }
    else L.push(`Débit de pointe au compteur : ${fmt(s.q, 2)} l/s (${fmt(s.q * 3.6, 2)} m³/h), ${s.x + s.chasses} appareils.`);
    L.push("");
    L.push("Tronçons (débit, tube, vitesse) :");
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x || x.vide) continue;
      L.push(`- ${t.id}, ${nomNoeud(t.de)} vers ${nomNoeud(t.vers)} : ${fmt(x.q, 2)} l/s, ${x.tube || "hors tableau"}, ${fmt(x.v, 2)} m/s`);
    }
    L.push("");
    L.push("Pressions à l'heure de pointe :");
    for (const n of reseau.noeuds) {
      const x = r.noeuds[n.id];
      if (x && n.type === "groupe") L.push(`- ${n.nom || n.id} : ${fmt(x.p, 2)} bar (statique ${fmt(x.pStat, 2)} bar)`);
    }
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }

  const APROPOS = {
    versions: [
      { v: "v3", date: "2026-12-14", titre: "Passage jour / nuit animé",
        texte: "Le passage du thème clair au thème sombre s'ouvre en cercle depuis le bouton et le soleil et la lune se remplacent, comme dans la Bible technique. Le choix est désormais commun à tous les outils." },
      { v: "v2", date: "2026-12-14", titre: "Boutons en icônes",
        texte: "En haut de la page, Ouvrir, Enregistrer, Synthèse et Note de calcul ne montrent plus que leur icône (le nom s'affiche au survol), le pilotage par une IA a sa propre icône, dont la couleur et la pastille disent l'état, et les boutons ne tournent plus au survol." },
      { v: "v1", date: "2026-11-28", titre: "Première version",
        texte: "Distribution intérieure d'eau froide saisie sur un synoptique par niveaux : logements et groupes d'appareils, nœuds, tronçons. Méthodes générale et simplifiée du NF DTU 60.11 P1-1, choix des diamètres par matériau, pertes de charge, pressions à l'heure de pointe et contrôles du § 3.1, débit de pointe à transmettre au VRD, note de calcul à la charte B27, synthèse à copier et enregistrement du réseau." }
    ],
    outil: [["Domaine", "installations intérieures d'eau froide des bâtiments d'habitation et de bureaux (NF DTU 60.11 P1-1, § 1)"],
      ["Contrôle du moteur", "node tests/test_dtu6011.js"]],
    methode: `<p><b>Méthode générale (§ 3.2).</b> Débit de base de chaque appareil (tableau 1). Installations individuelles : coefficients du tableau 2 et débit probable de la figure 1. Parties collectives : coefficient de simultanéité y = 0,8/√(x - 1), x étant le nombre d'appareils en aval, avec les robinets de chasse comptés à part et une seule machine à laver par logement (§ 3.2.2). Diamètre : le plus petit tube du matériau qui tient 2 m/s en distribution et 1,5 m/s en colonne montante (§ 3.1).</p>
      <p><b>Méthode simplifiée (§ 3.3).</b> Unités de charge par appareil (tableau 3) et diamètres lus dans le tableau du matériau (tableaux 4 à 11). Elle est exclue quand une utilisation dure plus de 15 min (§ 3.3.1).</p>
      <p><b>Pertes de charge.</b> Perte linéaire de l'eau froide j = 6·V<sup>1,848</sup>/D<sup>1,279</sup> en Pa/m (§ 3.2.1.3), majorée des pertes singulières choisies par le projeteur : le DTU n'en fixe pas la valeur.</p>
      <p><b>Pressions.</b> Pression au compteur diminuée des pertes de charge et du dénivelé. Contrôles du § 3.1 : 1 bar au moins à l'entrée de chaque logement en collectif, 4 bar au plus en statique (réducteur au-delà), vitesse limite de 2,2 m/s.</p>`,
    sources: [
      ["Débits et diamètres", "NF DTU 60.11 P1-1 (août 2013), tableau 1 : débits de base et diamètres minimaux des appareils"],
      ["Installations individuelles", "NF DTU 60.11 P1-1, tableau 2 et figure 1 (figure relevée point par point)"],
      ["Simultanéité", "NF DTU 60.11 P1-1, § 3.2.2 et figure 4 : coefficient y, robinets de chasse, machines à laver"],
      ["Pertes de charge", "NF DTU 60.11 P1-1, § 3.2.1.3 : formule de l'eau froide, rugosité 0,1 mm"],
      ["Vitesses et pressions", "NF DTU 60.11 P1-1, § 3.1 : 2 m/s en distribution, 1,5 m/s en colonne, limite 2,2 m/s, 4 bar statique, 1 bar par logement"],
      ["Méthode simplifiée", "NF DTU 60.11 P1-1, § 3.3 : unités de charge (tableau 3), diamètres par matériau (tableaux 4 à 11)"]
    ]
  };
  const AIDES_PAGE = {
    methode: { titre: "Méthode", texte: "<p><b>Générale</b> (§ 3.2) : débits du tableau 1, simultanéité y = 0,8/√(x - 1) des parties collectives, diamètres à la vitesse du § 3.1 ; figure 1 pour un logement seul.</p><p><b>Simplifiée</b> (§ 3.3) : unités de charge du tableau 3 et diamètres lus dans le tableau du matériau. Exclue si une utilisation dure plus de 15 min (§ 3.3.1).</p>" },
    pmin: { titre: "Pression à l'heure de pointe", texte: "<p>Pression disponible au compteur pendant la pointe de consommation, donnée par le distributeur d'eau. C'est d'elle que partent les pressions calculées à chaque logement.</p><p>Contrôles : 1 bar au moins à l'entrée de chaque logement en collectif d'habitation, et 3 m de hauteur piézométrique (0,29 bar) en tout point de puisage (§ 3.1 et sa note 3).</p>" },
    pstat: { titre: "Pression statique", texte: "<p>Pression au compteur sans puisage. Elle sert au contrôle des 4 bar du § 3.1 : au-delà, un réducteur de pression est à prévoir.</p>" },
    emplacement: { titre: "Emplacement du tronçon", texte: "<p>Déduit du tracé, il ne se saisit pas : un tronçon qui change de niveau est une colonne montante, les autres sont de la distribution.</p><p>Il fixe la vitesse de calcul de la méthode générale (§ 3.1) : 1,5 m/s en colonne montante, 2 m/s ailleurs.</p>" },
    hauteur: { titre: "Hauteur", texte: "<p>Hauteur du point au-dessus du plancher de son niveau, en mètres. Elle compte dans le dénivelé depuis le compteur.</p>" },
    nombre: { titre: "Nombre", texte: "<p>Logements ou groupes identiques desservis depuis ce point : les appareils saisis sont multipliés par ce nombre.</p>" },
    batiment: { titre: "Entrée de bâtiment", texte: "<p>Ce nœud est l'entrée d'un bâtiment : tout ce qu'il dessert est encadré sur le synoptique, et son débit de pointe est donné à part dans les résultats, la note et le texte copié pour le VRD. Pour plusieurs bâtiments sur un même compteur ; quand chaque bâtiment a son compteur, ajoutez plutôt un compteur par le bouton \"Compteur\".</p>" },
    logement: { titre: "Entrée de logement", texte: "<p>En habitation collective, la pression à l'entrée de chaque logement doit atteindre 1 bar au moins (§ 3.1). Cocher pour que ce contrôle s'applique à ce point.</p>" },
    singulieres: { titre: "Pertes singulières", texte: "<p>Pertes des coudes, tés et robinets, en pourcentage des pertes linéaires. Le NF DTU 60.11 P1-1 n'en fixe pas la valeur : c'est un choix du projeteur, repris comme hypothèse dans la note.</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  initAffaire();
  parametres();
  syn.normaliser();
  if (!syn.sel) { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
  recalculer(false);
  panneau();
  let cadre = false;
  CHARTE.initOnglets("calculette_ef_cvc_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js,
     docs/pilotage-ia.md). Un agent lit, charge ou calcule un réseau et produit la note. */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  if (window.B27_IA) window.B27_IA.brancherPage("cvc", {
    cle: CLE, versionTrace: Synoptique.VERSION_TRACE,
    reseau: () => reseau, resultat: () => resultat,
    installer: (r, disposer) => { reseau = r; const k = disposer ? syn.disposer() : 0; remplacer(r); return k; },
    pret: () => !!(resultat && reseau.troncons.length),
    affaire: affaireIA,
    note: () => noteCVC()
  });
})();
