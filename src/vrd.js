/* Calculette Eau froide, volet VRD : la page. Même synoptique que la calculette CVC, mais vu du
   dessus (option plan) : pas de niveaux, la cote de chaque élément se saisit dans son panneau. */
(function () {
  "use strict";
  const E = window.EN805, fmt = E.fmt;
  const CLE = "calculette_ef_vrd";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function vierge() {
    return {
      projet: "",
      parametres: { materiau: "pe11", k: 0.4, singulieres: 0, vMax: 1.5, pMin: 2.5, pStat: 4, pCompteur: 0.3, pAppareils: 0.2, diBranchement: 0 },
      noeuds: [{ id: "B", nom: "Branchement", type: "source", etage: 0, hauteur: 100, x: 0, y: 0 }],
      troncons: [], trace: Synoptique.VERSION_TRACE, vue: "plan"
    };
  }
  function exemple() {
    const r = vierge();
    r.projet = "Exemple, trois bâtiments";
    r.noeuds[0].surpresseur = true;
    r.noeuds.push(
      { id: "N1", nom: "Té 1", type: "noeud", etage: 0, hauteur: 101, x: 240, y: 0 },
      { id: "N2", nom: "Bât A", type: "groupe", etage: 0, hauteur: 102.5, debit: 1.2, pRequise: 3.0, x: 240, y: 90 },
      { id: "N3", nom: "Té 2", type: "noeud", etage: 0, hauteur: 101.5, x: 460, y: 0 },
      { id: "N4", nom: "Bât B", type: "groupe", etage: 0, hauteur: 102, debit: 0.9, pRequise: 2.5, x: 460, y: -90 },
      { id: "N5", nom: "Bât C", type: "groupe", etage: 0, hauteur: 103, debit: 1.5, pRequise: 3.5, x: 660, y: 0 });
    r.troncons.push(
      { id: "T1", de: "B", vers: "N1", longueur: 45 },
      { id: "T2", de: "N1", vers: "N2", longueur: 12 },
      { id: "T3", de: "N1", vers: "N3", longueur: 60 },
      { id: "T4", de: "N3", vers: "N4", longueur: 10 },
      { id: "T5", de: "N3", vers: "N5", longueur: 70 });
    return r;
  }

  let reseau = charger() || vierge();
  let resultat = null;
  function charger() { try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function memoriser() { try { localStorage.setItem(CLE, JSON.stringify(reseau)); } catch (e) { /* rien */ } }
  const nomNoeud = id => { const n = reseau.noeuds.find(x => x.id === id); return n ? (n.nom || n.id) : id; };

  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    plan: true,
    cote: n => `cote ${fmt(Number(n.hauteur) || 0, 2)} m`,
    lettreSource: "B",
    modifie: () => recalculer(),
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideMode"),
    nomGroupe: "bâtiment",
    nouveauNoeud: n => { n.nom = "Té " + (reseau.noeuds.filter(x => x.type === "noeud").length + 1); },
    message,
    resume: n => `${fmt(Number(n.debit) || 0, 2)} l/s, ${fmt(Number(n.pRequise) || 0, 1)} bar requis`,
    nouveauGroupe: n => {
      const nb = reseau.noeuds.filter(x => x.type === "groupe" && x !== n).length;
      Object.assign(n, { nom: "Bât " + String.fromCharCode(65 + nb), nombre: 1, debit: 1, pRequise: 3 });
    },
    nouveauTroncon: (t, a, b) => { t.longueur = 20; if (a && b && !Number(b.hauteur)) b.hauteur = Number(a.hauteur) || 0; },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r || r.vide) return { lignes: [t.id], niveau: null };
      return { lignes: [`${t.id}  ${r.tube || "hors liste"}`, `${fmt(r.q, 2)} l/s  ${fmt(r.v, 2)} m/s`], niveau: alerteDe(t.id) || "ok" };
    },
    critique: () => affichage === "critique" && resultat && resultat.critique
      ? { troncons: new Set(resultat.critique.etapes.map(e => e.troncon)), noeud: resultat.critique.noeud } : null,
    etatNoeud: n => {
      const r = resultat && resultat.noeuds[n.id];
      if (!r) return null;
      const s = resultat.surpresseur;
      if (n.type === "noeud") return { niveau: null, texte: `${fmt(Number(n.hauteur) || 0, 2)} m` + (n.surpresseur ? s && s.necessaire ? `, surpresseur ${fmt(s.hmt, 1)} mCE` : ", surpresseur" : "") };
      if (n.type === "source") return { niveau: null, texte: `${fmt(n.hauteur, 2)} m` + (n.surpresseur && s && s.necessaire ? `, surpresseur ${fmt(s.hmt, 1)} mCE` : "") };
      const pf = r.pAvecSurp != null ? r.pAvecSurp : r.p;
      return { niveau: alerteDe(n.id), texte: `${fmt(pf, 2)} bar livrés` };
    }
  });
  function alerteDe(id) {
    const a = resultat ? resultat.alertes.filter(x => x.cible === id) : [];
    return a.some(x => x.niveau === "haute") ? "haute" : a.length ? "moyenne" : null;
  }

  function recalculer(sauver = true) {
    resultat = E.calculer(reseau);
    syn.dessiner(); resultats(); resultatSelection();
    if (sauver) memoriser();
  }
  const chiffre = (v, l) => `<div class="chiffre"><div class="val">${v}</div><div class="lib">${l}</div></div>`;

  function resultats() {
    const r = resultat, s = r.surpresseur;
    const qTot = reseau.noeuds.filter(n => n.type === "groupe").reduce((a, n) => a + (Number(n.debit) || 0), 0);
    $("chiffres").innerHTML = chiffre(`${fmt(qTot, 2)} l/s`, "somme des débits de pointe") +
      chiffre(s ? (s.necessaire ? `${fmt(s.hmt, 1)} mCE` : "non") : "-", s && s.necessaire ? `surpresseur, soit ${fmt(s.dp, 2)} bar` : "surpresseur nécessaire") +
      chiffre(s && s.necessaire ? `${fmt(s.q, 2)} l/s` : "-", s && s.necessaire ? `débit du surpresseur, ${fmt(s.q * 3.6, 2)} m³/h` : "débit du surpresseur");
    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join("")
      : (reseau.troncons.length ? `<li class="ok">Aucune alerte : vitesses dans la plage de la NF EN 805 (A.10) et pressions livrées.</li>` : "");

    let h = `<thead><tr><th>Tronçon</th><th>De</th><th>Vers</th><th>Q (l/s)</th><th>Matériau</th><th>Tube</th><th>di (mm)</th><th>v (m/s)</th><th>Re</th><th>λ</th><th>j (Pa/m)</th><th>L (m)</th><th>ΔP (mbar)</th></tr></thead><tbody>`;
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x) { h += `<tr class="clic" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td><td colspan="10" class="g vide">non relié</td></tr>`; continue; }
      const cl = alerteDe(t.id) || "";
      h += `<tr class="clic ${syn.sel && syn.sel.id === t.id ? "choisi" : ""}" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td>
        <td><b>${fmt(x.q, 2)}</b></td><td class="g">${esc(E.MATERIAUX[x.materiau].nom)}</td><td class="g">${esc(x.tube || "-")}</td><td>${fmt(x.di, 1)}</td>
        <td class="${cl}">${fmt(x.v, 2)}</td><td>${fmt(x.re, 0)}</td><td>${fmt(x.lambda, 4)}</td><td>${fmt(x.j, 0)}</td><td>${fmt(x.longueur, 1)}</td><td>${fmt(x.dp / 100, 0)}</td></tr>`;
    }
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : posez des bâtiments sur le synoptique.</td></tr></tbody>`;

    let g = `<thead><tr><th>Bâtiment</th><th>Cote (m)</th><th>Débit (l/s)</th><th>Requis (bar)</th><th>Sans surpresseur (bar)</th><th>Avec surpresseur (bar)</th><th>Statique maxi (bar)</th></tr></thead><tbody>`;
    for (const n of reseau.noeuds.filter(n => n.type === "groupe")) {
      const x = r.noeuds[n.id];
      if (!x) continue;
      const cl = alerteDe(n.id) || "";
      g += `<tr class="clic" data-n="${n.id}"><td>${esc(n.nom)}</td><td>${fmt(x.z, 2)}</td><td>${fmt(n.debit, 2)}</td><td>${fmt(n.pRequise, 2)}</td>
        <td>${fmt(x.p, 2)}</td><td class="${cl}">${x.pAvecSurp != null ? fmt(x.pAvecSurp, 2) : "-"}</td><td>${fmt(x.pStatSurp != null ? x.pStatSurp : x.pStat, 2)}</td></tr>`;
    }
    $("tabNoeuds").innerHTML = g + "</tbody>";

    let sp = "";
    if (!s) sp = `<p class="vide">Pas de calcul.</p>`;
    else if (!s.necessaire) sp = `<p>Pas de surpresseur nécessaire : la pression de service minimale disponible couvre le dénivelé, les pertes de charge, le compteur et les appareils jusqu'au bâtiment le plus défavorisé (NF EN 806-2, § 15.2.1).</p>`;
    else {
      const lignes = [
        ["Emplacement", esc(s.nom || s.siege)],
        ["Débit (débit de pointe en aval)", `<b>${fmt(s.q, 2)} l/s</b> (${fmt(s.q * 3.6, 2)} m³/h)`],
        ["Surpression", `<b>${fmt(s.dp, 2)} bar</b>, soit ${fmt(s.hmt, 1)} mCE, fixée par ${esc(s.pire)} (§ 15.3.4)`],
        ["Arrivée au surpresseur", s.diBranchement ? `di ${fmt(s.diBranchement, 1)} mm, ${fmt(s.vArret, 2)} m/s au débit de pointe` : "diamètre inconnu"]
      ];
      if (s.vArret != null) {
        lignes.push(["Réservoir sous pression à l'aspiration", s.directPossible
          ? `pas obligatoire en raccordement direct : l'arrêt de toutes les pompes change la vitesse d'arrivée de ${fmt(s.vArret, 2)} m/s, sous 0,5 m/s (§ 15.3.5.2 a)`
          : `<b>nécessaire</b> en raccordement direct : l'arrêt de toutes les pompes changerait la vitesse d'arrivée de ${fmt(s.vArret, 2)} m/s, au-delà de 0,5 m/s (§ 15.3.5.2 a), sauf si le critère de pression du § 15.3.5.2 b est garanti.`]);
        lignes.push(["Raccordement indirect", "bâche à l'air libre exigée seulement si, du fait du soutirage par le surpresseur, la pression minimale de débit ne peut pas être obtenue au point de soutirage le plus élevé, ou si l'eau du réseau public peut se mélanger à celle d'un réseau privé, outre les exigences nationales ou locales (§ 15.3.5.3)." ]);
        lignes.push(["Pompes", s.directPossible
          ? `sans réservoir, <b>${s.pompes}</b> pompes au moins de ${fmt(s.qPompe, 2)} l/s, pour que chaque démarrage ou arrêt change la vitesse d'arrivée de 0,15 m/s au plus (§ 15.3.5.2 a)`
          : "avec réservoir, le nombre de pompes n'est pas fixé par les textes : au choix du fabricant pour la plage de débit (NF EN 805, A.21)"]);
        lignes.push(["Pompe de secours", "doublement à envisager si la continuité de l'alimentation l'exige (NF EN 805, A.21)"]);
        lignes.push(["Volume du réservoir", "non calculé : ni la NF EN 805 ni la NF EN 806-2 ne donnent de méthode ; à définir avec le fabricant du surpresseur"]);
      }
      sp = `<table class="res" id="tabSurp">${lignes.map(([a, b]) => `<tr><td class="g">${a}</td><td class="g" style="white-space:normal">${b}</td></tr>`).join("")}</table>`;
    }
    $("surpresseur").innerHTML = sp;
    resumer(qTot, s, al);
    const hyp = r.hypotheses.slice();
    for (const m of new Set(reseau.troncons.map(t => t.materiau || reseau.parametres.materiau))) {
      if (E.MATERIAUX[m] && !E.MATERIAUX[m].verifie) hyp.push(`${E.MATERIAUX[m].nom} : diamètre intérieur estimé avec une épaisseur DE / SDR, la NF EN 12201-2 n'étant pas disponible : à recaler sur la fiche du fabricant.`);
      if (m === "fonte") hyp.push("Fonte : diamètre intérieur estimé avec l'épaisseur minimale de paroi et le mortier nominal (NF EN 545, tableaux 9 et 16) : à recaler sur la fiche du fabricant.");
    }
    $("bilan").innerHTML = BILAN.html(r.critique, { vrd: true, nom: nomNoeud, ico: CHARTE.ico });
    $("hypotheses").innerHTML = hyp.map(t => `<li>${esc(t)}</li>`).join("");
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
      for (const t of reseau.troncons) vt[t.id] = (E.MATERIAUX[t.materiau || reseau.parametres.materiau] || {}).nom;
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
    if (tr) syn.selectionner(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
  });

  /* ---------------- panneau */
  /* Champ du panneau de sélection, à la charte (.fld) ; l'explication passe dans une bulle (i). */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  function optionsMateriau(val, defaut) {
    let h = defaut ? `<option value="">Par défaut (${esc(E.MATERIAUX[reseau.parametres.materiau].nom)})</option>` : "";
    for (const [id, m] of Object.entries(E.MATERIAUX)) h += `<option value="${id}" ${val === id ? "selected" : ""}>${esc(m.nom)}</option>`;
    return h;
  }
  function blocTroncon(t) {
    const mat = t.materiau || reseau.parametres.materiau;
    let tubes = `<option value="">Automatique</option>`;
    for (const c of E.MATERIAUX[mat].tubes) tubes += `<option value="${c.di}" ${Number(t.diForce) === c.di ? "selected" : ""}>${esc(c.tube)} (di ${fmt(c.di, 1)})</option>`;
    return `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</span></h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="1" data-t="longueur" value="${t.longueur ?? ""}">`) +
      champ("Débit imposé (l/s)", `<input type="number" min="0" step="0.05" data-t="debitForce" value="${t.debitForce || ""}" placeholder="somme aval">`, "debitForce") +
      champ("Matériau", `<select data-t="materiau">${optionsMateriau(t.materiau || "", true)}</select>`, null, true) +
      champ("Diamètre", `<select data-t="diForce">${tubes}</select>`, null, true) +
      `</div><div id="selRes"></div></section>`;
  }
  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Le réseau est vu du dessus, sans échelle : les longueurs se saisissent dans le panneau. Pour saisir : outil Tracer, cliquez le branchement ou un nœud, puis l'arrivée de chaque tronçon. Un nœud en bout de ligne devient un bâtiment par "En bâtiment" ; saisissez son débit de pointe, transmis par le chargé d'affaires CVC, et la pression qu'il demande. Les dénivelés viennent des cotes, saisies point par point. Le surpresseur se place sur le branchement ou sur un nœud.</p>`;
      return;
    }
    if (sel.type === "troncon") {
      const t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
      lierTroncon(el, t);
    } else {
      const n = reseau.noeuds.find(x => x.id === sel.id);
      if (!n) { syn.sel = null; return panneau(); }
      let h = `<section class="sel-bloc"><h3>${n.type === "source" ? "Branchement" : n.type === "groupe" ? "Bâtiment livré" : "Nœud"}</h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true) +
        champ("Cote (m)", `<input type="number" step="0.05" data-n="hauteur" value="${n.hauteur ?? 0}">`, n.type === "groupe" ? "coteBat" : "cote");
      if (n.type !== "source") h += champ("Type", `<select data-n="type"><option value="groupe" ${n.type === "groupe" ? "selected" : ""}>Bâtiment</option><option value="noeud" ${n.type === "noeud" ? "selected" : ""}>Nœud</option></select>`);
      if (n.type === "groupe") h +=
        champ("Débit de pointe (l/s)", `<input type="number" min="0" step="0.01" data-n="debit" value="${n.debit ?? 0}">`, "debit") +
        champ("Pression requise (bar)", `<input type="number" min="0" step="0.1" data-n="pRequise" value="${n.pRequise ?? 0}">`, "prequise");
      h += `</div>`;
      if (n.type !== "groupe") h += `<label class="case" style="margin-top:12px"><input type="checkbox" data-n="surpresseur" ${n.surpresseur ? "checked" : ""}> Le surpresseur est ici</label>`;
      h += `</section>`;
      const t = reseau.troncons.find(x => x.vers === n.id);
      if (t) h += blocTroncon(t);
      if (n.type !== "source") h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (k === "surpresseur") { for (const x of reseau.noeuds) x.surpresseur = false; n.surpresseur = inp.checked; }
        else if (k === "type") { if (!syn.transformer(n.id, inp.value)) inp.value = n.type; return; }
        else if (k === "nom") n.nom = inp.value;
        else n[k] = Number(inp.value) || 0;
        recalculer();
      }));
      if (t) lierTroncon(el, t);
    }
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
  }
  const DZ = t => { const a = reseau.noeuds.find(x => x.id === t.de), b = reseau.noeuds.find(x => x.id === t.vers); return a && b ? (Number(b.hauteur) || 0) - (Number(a.hauteur) || 0) : 0; };
  function lierTroncon(el, t) {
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
      if (k === "materiau") { t.materiau = inp.value || undefined; delete t.diForce; recalculer(); panneau(); return; }
      if (k === "diForce") { if (inp.value) t.diForce = Number(inp.value); else delete t.diForce; }
      else if (k === "debitForce") { if (Number(inp.value) > 0) t.debitForce = Number(inp.value); else delete t.debitForce; }
      else t[k] = Math.max(0, Number(inp.value) || 0);
      recalculer();
    }));
  }
  function resultatSelection() {
    const div = $("selRes");
    if (!div || !syn.sel) return;
    const t = syn.sel.type === "troncon" ? reseau.troncons.find(x => x.id === syn.sel.id) : reseau.troncons.find(x => x.vers === syn.sel.id);
    const x = t && resultat.troncons[t.id];
    if (!x || x.vide) { div.innerHTML = `<p class="vide">Pas de débit en aval.</p>`; return; }
    const l = [["Débit", `<b>${fmt(x.q, 2)} l/s</b>`], ["Tube", x.tube ? `<b>${esc(x.tube)}</b>, di ${fmt(x.di, 1)} mm${x.force ? " (imposé)" : ""}` : "hors liste"],
      ["Vitesse", `${fmt(x.v, 2)} m/s`], ["Reynolds, λ", `${fmt(x.re, 0)} ; ${fmt(x.lambda, 4)}`], ["Perte de charge", `${fmt(x.j, 0)} Pa/m, ${fmt(x.dp / 100, 0)} mbar`]];
    div.innerHTML = `<dl class="det">${l.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  }

  /* ---------------- paramètres */
  const lies = { pMin: "pMin", pStat: "pStat", pCompteur: "pCompteur", pAppareils: "pAppareils", pDiB: "diBranchement", pMateriau: "materiau", pK: "k", pSing: "singulieres", pVmax: "vMax" };
  function parametres() {
    const p = reseau.parametres;
    $("pMateriau").innerHTML = optionsMateriau(p.materiau, false);
    for (const [id, k] of Object.entries(lies)) $(id).value = p[k];
  }
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener(id === "pMateriau" ? "change" : "input", e => {
    reseau.parametres[k] = id === "pMateriau" ? e.target.value : Number(e.target.value) || 0;
    recalculer(); if (id === "pMateriau") panneau();
  });

  $("bCadrer").addEventListener("click", () => syn.cadrer());
  const REDISPOSE = "Synoptique redessiné vu du dessus : la place des bâtiments a changé, le calcul reste le même.";
  function remplacer(r) { reseau = r; if (syn.normaliser()) message(REDISPOSE); syn.sel = null; { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; } initAffaire(); parametres(); recalculer(); panneau(); if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false; }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  $("bExemple").addEventListener("click", () => { if (!reseau.troncons.length || confirm("Remplacer le réseau en cours par l'exemple ?")) remplacer(exemple()); });
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "calculette-eau-froide-vrd 1", ...reseau }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = (reseau.projet || "reseau").replace(/[\\/:*?"<>|]+/g, "_") + " - eau froide VRD.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { const r = JSON.parse(await f.text()); if (!r.parametres || !Array.isArray(r.noeuds)) throw new Error(); delete r.format; remplacer(r); }
    catch (err) { message("Ce fichier n'est pas un réseau de la calculette VRD."); }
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
  function noteVRD() {
    const r = resultat, p = reseau.parametres, s = r.surpresseur, a = reseau.affaire;
    const n = new NoteB27(a, "Réseau extérieur d'eau potable et surpresseur", "eau potable VRD");
    const bats = reseau.noeuds.filter(x => x.type === "groupe");
    const qTot = bats.reduce((t, x) => t + (Number(x.debit) || 0), 0);

    n.titre1("Objet");
    n.para("La présente note dimensionne le réseau enterré d'eau potable de l'opération, du branchement jusqu'aux points de livraison des bâtiments : débits, diamètres, vitesses, pertes de charge et pressions livrées. Elle fixe la surpression nécessaire et le point de fonctionnement du surpresseur.");
    n.chiffresCles([[fmt(qTot, 2), "l/s", "somme des débits de pointe"], [s && s.necessaire ? fmt(s.q, 2) : "-", "l/s", "débit du surpresseur"],
      [s && s.necessaire ? fmt(s.hmt, 1) : "-", "mCE", "surpression"], [String(bats.length), "", "bâtiments livrés"]]);

    n.titre1("Hypothèses et méthode");
    n.titre2("Textes de référence");
    n.puces([
      "NF EN 805 (février 2025), alimentation en eau, exigences pour les réseaux extérieurs aux bâtiments : calcul hydraulique (§ 7.3), rugosité (§ 7.3.3 et A.9), vitesses (§ 7.3.4 et A.10).",
      "NF EN 806-2 (novembre 2005), installations d'eau destinée à la consommation humaine à l'intérieur des bâtiments, conception : surpression (§ 15).",
      "NF EN 545 (décembre 2010), tuyaux en fonte ductile : dimensions (tableaux 9 et 16), pour les tronçons en fonte."
    ]);
    n.titre2("Données d'entrée");
    n.tableau(["Donnée", "Valeur", "Origine"], [
      ["Pression de service minimale disponible au branchement", fmt(p.pMin, 2) + " bar", "donnée du distributeur ou hypothèse"],
      ["Pression statique maximale au branchement", fmt(p.pStat, 2) + " bar", "donnée du distributeur ou hypothèse"],
      ["Perte de charge du compteur", fmt(p.pCompteur, 2) + " bar", "donnée du distributeur ou hypothèse"],
      ["Autres appareils (disconnecteur, filtre...)", fmt(p.pAppareils, 2) + " bar", "hypothèse"],
      ["Matériau par défaut", E.MATERIAUX[p.materiau].nom, "choix du projet"],
      ["Rugosité de calcul k", fmt(p.k, 2) + " mm", "NF EN 805, A.9"],
      ["Pertes de charge singulières", fmt(p.singulieres, 0) + " %", Number(p.singulieres) ? "hypothèse (rugosité k1)" : "incluses dans k2"],
      ["Vitesse de choix des diamètres", fmt(p.vMax, 1) + " m/s", "NF EN 805, A.10 : 0,5 à 2,0 m/s"]
    ], { largeurs: [44, 22, 34] });
    n.titre2("Bâtiments livrés");
    n.tableau(["Bâtiment", "Cote (m)", "Débit de pointe (l/s)", "Pression requise (bar)"],
      bats.map(b => [b.nom, fmt(b.hauteur, 2), fmt(b.debit, 2), fmt(b.pRequise, 2)]), { droite: [1, 2, 3], largeurs: [34, 18, 24, 24],
      legende: "Débits de pointe et pressions requises transmis par le lot CVC (calcul selon le NF DTU 60.11 P1-1)." });
    n.titre2("Méthode");
    n.puces([
      "Pertes de charge par la formule de Darcy-Weisbach, coefficient de perte de charge par la formule de Colebrook (NF EN 805, § 7.3.2, formules 1 à 4).",
      "Viscosité cinématique de l'eau : 1,31 × 10⁻⁶ m²/s, eau à 10 °C environ.",
      "Diamètre de chaque tronçon : le plus petit de la gamme qui tient la vitesse de choix au débit du tronçon.",
      "Pression livrée = pression disponible au branchement, diminuée du compteur, des autres appareils, des pertes de charge et du dénivelé.",
      "Surpression = plus grand écart entre la pression requise et la pression livrée sans surpresseur, au bâtiment le plus défavorisé (NF EN 806-2, § 15.2.1 et 15.3.4).",
      "Raccordement direct du surpresseur sans réservoir sous pression à l'aspiration si la vitesse dans la conduite d'arrivée ne varie pas de plus de 0,15 m/s à chaque démarrage ou arrêt d'une pompe, ni de plus de 0,5 m/s à l'arrêt de toutes les pompes (NF EN 806-2, § 15.3.5.2 a), ou si la tenue de la pression est garantie (§ 15.3.5.2 b, non calculé ici). Raccordement indirect par bâche à l'air libre dans les seuls cas du § 15.3.5.3, outre les exigences nationales ou locales."
    ]);
    const hyp = r.hypotheses.map(NB.remis);
    for (const m of new Set(reseau.troncons.map(t => t.materiau || p.materiau))) {
      if (E.MATERIAUX[m] && !E.MATERIAUX[m].verifie) hyp.push(`${E.MATERIAUX[m].nom} : diamètre intérieur estimé avec une épaisseur égale au diamètre extérieur divisé par le SDR, à confirmer avec la fiche du fabricant retenu.`);
      if (m === "fonte") hyp.push("Fonte ductile : diamètre intérieur estimé avec l'épaisseur minimale de paroi et l'épaisseur nominale du revêtement de mortier (NF EN 545, tableaux 9 et 16), à confirmer avec la fiche du fabricant retenu.");
    }
    if (hyp.length) { n.titre2("Hypothèses de calcul"); n.puces(hyp); }

    n.titre1("Synoptique", true);
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), "Synoptique du réseau enterré, vu du dessus, sans échelle : tronçon, tube, débit et vitesse ; cote de chaque point ; pression livrée à chaque bâtiment.");

    n.titre1("Résultats", true);
    n.titre2("Tronçons");
    const lignesT = reseau.troncons.map(t => [t, r.troncons[t.id]]).filter(([, x]) => x && !x.vide).map(([t, x]) => [
      t.id, `${nomNoeud(t.de)} vers ${nomNoeud(t.vers)}`, fmt(x.q, 2), x.tube || "hors gamme", fmt(x.di, 1), fmt(x.v, 2), fmt(x.lambda, 4), fmt(x.longueur, 1), fmt(x.dp / 100, 0)]);
    n.tableau(["Tronçon", "De, vers", "Q (l/s)", "Tube", "di (mm)", "v (m/s)", "λ", "L (m)", "ΔP (mbar)"], lignesT,
      { droite: [2, 4, 5, 6, 7, 8], largeurs: [9, 25, 9, 16, 9, 8, 8, 7, 9] });
    n.titre2("Pressions livrées");
    n.tableau(["Bâtiment", "Requise (bar)", "Sans surpresseur (bar)", "Avec surpresseur (bar)", "Statique maxi (bar)"],
      bats.filter(b => r.noeuds[b.id]).map(b => { const x = r.noeuds[b.id]; return [b.nom, fmt(b.pRequise, 2), fmt(x.p, 2), x.pAvecSurp != null ? fmt(x.pAvecSurp, 2) : "-", fmt(x.pStatSurp != null ? x.pStatSurp : x.pStat, 2)]; }),
      { droite: [1, 2, 3, 4], largeurs: [28, 16, 19, 19, 18], legende: "Pression statique maximale : pression statique du branchement, plus la surpression le cas échéant, moins le dénivelé." });
    BILAN.note(n, r.critique, { vrd: true, nom: nomNoeud });

    n.titre1("Surpresseur");
    if (!s || !s.necessaire) {
      n.encadre("la pression de service minimale disponible couvre le dénivelé, les pertes de charge, le compteur et les appareils jusqu'au bâtiment le plus défavorisé : aucun surpresseur n'est nécessaire (NF EN 806-2, § 15.2.1).", "Retenu", "ok");
    } else {
      const l = [["Emplacement", s.nom || s.siege], ["Débit", `${fmt(s.q, 2)} l/s, soit ${fmt(s.q * 3.6, 2)} m³/h`],
        ["Surpression", `${fmt(s.dp, 2)} bar, soit ${fmt(s.hmt, 1)} mCE, fixée par ${s.pire}`]];
      if (s.vArret != null) {
        l.push(["Conduite d'arrivée", `di ${fmt(s.diBranchement, 1)} mm, ${fmt(s.vArret, 2)} m/s au débit de pointe`]);
        l.push(["Réservoir sous pression à l'aspiration", s.directPossible ? "non obligatoire en raccordement direct (variation de vitesse sous 0,5 m/s à l'arrêt de toutes les pompes, § 15.3.5.2 a)" : "nécessaire en raccordement direct (variation de vitesse au-delà de 0,5 m/s à l'arrêt de toutes les pompes, § 15.3.5.2 a), sauf si le critère de pression du § 15.3.5.2 b est garanti"]);
        l.push(["Raccordement indirect", "bâche à l'air libre exigée seulement si, du fait du soutirage par le surpresseur, la pression minimale de débit ne peut pas être obtenue au point de soutirage le plus élevé, ou si l'eau du réseau public peut se mélanger à celle d'un réseau privé, outre les exigences nationales ou locales (§ 15.3.5.3)"]);
        l.push(["Pompes", s.directPossible ? `sans réservoir, ${s.pompes} pompes au moins de ${fmt(s.qPompe, 2)} l/s chacune (palier de 0,15 m/s au plus)` : "nombre et débit unitaire à définir avec le fabricant pour couvrir la plage de débit"]);
        l.push(["Secours", "doublement des pompes à envisager si la continuité de l'alimentation l'exige (NF EN 805, A.21)"]);
        l.push(["Volume du réservoir", "à définir avec le fabricant du surpresseur"]);
      }
      n.tableau(["Élément", "Valeur"], l, { largeurs: [28, 72] });
      n.encadre(`surpresseur de **${fmt(s.q, 2)} l/s** (${fmt(s.q * 3.6, 2)} m³/h) sous une surpression de **${fmt(s.hmt, 1)} mCE** (${fmt(s.dp, 2)} bar), point de fonctionnement à transmettre au fabricant.`, "Retenu", "ok");
    }
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");
    return n;
  }
  $("bNote").addEventListener("click", () => { if (!resultat || !reseau.troncons.length) { message("Rien à mettre dans la note : saisissez d'abord le réseau."); return; } noteVRD().ouvrir(); });

  /* ---------------- charte des outils B27 : pastilles, synthèse, à propos, aides */
  function resumer(qTot, s, al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    p.push(qTot ? { etat: "ok", ico: "goutte", texte: `${fmt(qTot, 2)} l/s`, titre: "Somme des débits de pointe des bâtiments" } : { etat: "attente", ico: "goutte", texte: "Débit", titre: "Pas encore de bâtiment", onglet: "reseau" });
    if (s && reseau.troncons.length) p.push(s.necessaire ? { etat: "ambre", ico: "jauge", texte: `Surpresseur ${fmt(s.hmt, 1)} mCE`, titre: `Surpresseur de ${fmt(s.q, 2)} l/s sous ${fmt(s.dp, 2)} bar` } : { etat: "ok", ico: "jauge", texte: "Sans surpresseur" });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }

  function synthese() {
    const r = resultat, p = reseau.parametres, s = r && r.surpresseur, a = reseau.affaire || {};
    const bats = reseau.noeuds.filter(n => n.type === "groupe");
    const L = [];
    L.push(`Réseau extérieur d'eau potable${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}`);
    L.push(`Calcul selon la NF EN 805 (février 2025), Darcy-Weisbach et Colebrook, rugosité k = ${fmt(p.k, 2)} mm, vitesse de choix ${fmt(p.vMax, 1)} m/s, matériau par défaut ${E.MATERIAUX[p.materiau].nom}.`);
    L.push(`Branchement : ${fmt(p.pMin, 2)} bar de pression de service minimale, ${fmt(p.pStat, 2)} bar statique, compteur ${fmt(p.pCompteur, 2)} bar, autres appareils ${fmt(p.pAppareils, 2)} bar.`);
    L.push("");
    if (!r || !reseau.troncons.length) { L.push("Pas encore de réseau saisi."); return L.join("\n"); }
    L.push("Tronçons (débit, tube, vitesse) :");
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x || x.vide) continue;
      L.push(`- ${t.id}, ${nomNoeud(t.de)} vers ${nomNoeud(t.vers)} : ${fmt(x.q, 2)} l/s, ${x.tube || "hors liste"}, ${fmt(x.v, 2)} m/s`);
    }
    L.push("");
    L.push("Pressions livrées (requise, sans surpresseur, avec surpresseur) :");
    for (const b of bats) {
      const x = r.noeuds[b.id];
      if (x) L.push(`- ${b.nom} : ${fmt(b.pRequise, 2)} bar requis, ${fmt(x.p, 2)} bar sans surpresseur${x.pAvecSurp != null ? ", " + fmt(x.pAvecSurp, 2) + " bar avec" : ""}`);
    }
    L.push("");
    if (s && s.necessaire) L.push(`Surpresseur : ${fmt(s.q, 2)} l/s (${fmt(s.q * 3.6, 2)} m³/h) sous ${fmt(s.hmt, 1)} mCE (${fmt(s.dp, 2)} bar), fixé par ${s.pire} (NF EN 806-2, § 15.3.4).`);
    else L.push("Pas de surpresseur nécessaire (NF EN 806-2, § 15.2.1).");
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }

  const APROPOS = {
    versions: [
      { v: "v1.1", date: "2026-12-02", titre: "Synoptique vu du dessus",
        texte: "Le réseau enterré se trace sur un plan vu du dessus et non plus sur une bande de niveau : tracé libre dans les deux directions, bâtiments dessinés en plan avec leur point de livraison, cotes affichées à chaque point. Les réseaux enregistrés se reprennent. Le calcul ne change pas." },
      { v: "v1", date: "2026-11-28", titre: "Première version",
        texte: "Réseau enterré d'eau potable saisi sur le même synoptique que le volet CVC : branchement, nœuds, bâtiments livrés avec leur débit de pointe et la pression qu'ils demandent. Pertes de charge par Darcy-Weisbach et Colebrook, choix des diamètres par matériau, pressions livrées, surpression et point de fonctionnement du surpresseur, choix du raccordement direct ou avec réservoir, note de calcul à la charte B27, synthèse à copier et enregistrement du réseau." }
    ],
    outil: [["Domaine", "réseau ramifié d'eau potable, du branchement aux bâtiments ; réseau maillé et défense incendie hors de l'outil"],
      ["Débits d'entrée", "débits de pointe transmis par le chargé d'affaires CVC (volet CVC de l'outil)"],
      ["Contrôle du moteur", "node tests/test_en805.js"]],
    methode: `<p><b>Pertes de charge.</b> Formule de Darcy-Weisbach, coefficient de perte de charge par la formule de Colebrook (NF EN 805, § 7.3.2, formules 1 à 4), viscosité cinématique de l'eau 1,31 × 10<sup>-6</sup> m²/s. Rugosité de calcul k2, raccords et vannes compris, ou k1 majorée des pertes singulières (§ 7.3.3 et A.9).</p>
      <p><b>Diamètres.</b> Le plus petit tube du matériau qui tient la vitesse de choix au débit du tronçon ; plage convenable de 0,5 à 2,0 m/s (A.10).</p>
      <p><b>Pressions.</b> Pression livrée = pression de service minimale au branchement, diminuée du compteur, des autres appareils, des pertes de charge et du dénivelé.</p>
      <p><b>Surpresseur.</b> Surpression = plus grand écart entre la pression requise et la pression livrée sans surpresseur, au bâtiment le plus défavorisé (NF EN 806-2, § 15.2.1 et 15.3.4) ; débit = débit de pointe en aval. Raccordement direct sans réservoir sous pression à l'aspiration si la vitesse dans la conduite d'arrivée ne varie pas de plus de 0,15 m/s à chaque démarrage ou arrêt d'une pompe, ni de plus de 0,5 m/s à l'arrêt de toutes les pompes (§ 15.3.5.2 a), ou si la tenue de la pression est garantie (§ 15.3.5.2 b, non calculé). Raccordement indirect par bâche à l'air libre dans les seuls cas du § 15.3.5.3. Volume du réservoir : aucune méthode dans ces textes, à définir avec le fabricant.</p>`,
    sources: [
      ["Calcul hydraulique", "NF EN 805 (février 2025), § 7.3.2 (Darcy-Weisbach et Colebrook), § 7.3.3 et A.9 (rugosité k1, k2), § 7.3.4 et A.10 (vitesses), A.21 (pompes de secours)"],
      ["Viscosité de l'eau", "1,31 × 10⁻⁶ m²/s, valeur du NF DTU 60.11 P3 (août 2013)"],
      ["Surpression", "NF EN 806-2 (novembre 2005), § 15.2.1, 15.3.4 et 15.3.5 (raccordement direct, § 15.3.5.2 ; indirect, § 15.3.5.3)"],
      ["Fonte ductile", "NF EN 545 (décembre 2010), tableaux 9 et 16 : épaisseurs de paroi et de revêtement"],
      ["Polyéthylène", "diamètre intérieur estimé avec une épaisseur DE / SDR, la NF EN 12201-2 n'étant pas disponible : à recaler sur la fiche du fabricant"]
    ]
  };
  const AIDES_PAGE = {
    pmin: { titre: "Pression de service minimale", texte: "<p>Pression disponible au branchement au moment de la pointe, donnée par le distributeur d'eau. Elle fixe la surpression nécessaire (NF EN 806-2, § 15.3.4).</p>" },
    rugosite: { titre: "Rugosité de calcul", texte: "<p><b>k2</b> tient compte des raccords et des vannes : 0,1 à 0,4 mm en adduction et conduites principales, 0,4 à 1,0 mm en conduites secondaires (NF EN 805, § 7.3.3 et A.9). Pertes singulières à 0.</p><p><b>k1</b> ne vise que la paroi du tube : ajouter alors les pertes singulières en pourcentage.</p>" },
    cote: { titre: "Cote", texte: "<p>Cote de la génératrice ou du terrain, dans la même référence pour tout le réseau.</p>" },
    coteBat: { titre: "Cote du point de livraison", texte: "<p>Cote de la pénétration ou du compteur du bâtiment, dans la même référence que le branchement.</p>" },
    debit: { titre: "Débit de pointe", texte: "<p>Débit de pointe du bâtiment, transmis par le chargé d'affaires CVC (volet CVC, NF DTU 60.11 P1-1).</p>" },
    prequise: { titre: "Pression requise", texte: "<p>Pression nécessaire au point de livraison au débit de pointe, donnée par le CVC.</p>" },
    debitForce: { titre: "Débit imposé", texte: "<p>Vide : le tronçon porte la somme des débits de pointe des bâtiments en aval. Une valeur saisie la remplace.</p>" },
    vitesse: { titre: "Vitesse de choix", texte: "<p>Vitesse visée pour choisir le diamètre de chaque tronçon. La NF EN 805 donne une plage convenable de 0,5 à 2,0 m/s (A.10).</p>" },
    dib: { titre: "Arrivée au surpresseur", texte: "<p>Diamètre intérieur de la conduite qui alimente le surpresseur. Il sert au choix du raccordement : sans réservoir sous pression à l'aspiration, l'arrêt de toutes les pompes ne doit pas changer la vitesse dans cette conduite de plus de 0,5 m/s (NF EN 806-2, § 15.3.5.2 a), à moins que la tenue de la pression soit garantie (§ 15.3.5.2 b). À 0, le diamètre du tronçon qui arrive au surpresseur est pris.</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  initAffaire();
  if (syn.normaliser()) message(REDISPOSE);
  if (!syn.sel) { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
  parametres(); recalculer(false); panneau();
  let cadre = false;
  CHARTE.initOnglets("calculette_ef_vrd_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js,
     docs/pilotage-ia.md). Un agent lit, charge ou calcule un réseau et produit la note. */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  if (window.B27_IA) window.B27_IA.brancherPage("vrd", {
    cle: CLE, versionTrace: Synoptique.VERSION_TRACE,
    reseau: () => reseau, resultat: () => resultat,
    installer: (r, disposer) => { reseau = r; const k = disposer ? syn.disposer() : 0; r.vue = "plan"; remplacer(r); return k; },
    pret: () => !!(resultat && reseau.troncons.length),
    affaire: affaireIA,
    note: () => noteVRD()
  });
})();
