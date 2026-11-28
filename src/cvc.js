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
      troncons: []
    };
  }
  const LOGT = { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1 };
  function exemple() {
    const r = vierge();
    r.projet = "Exemple, petit collectif R+3";
    r.parametres.etages = [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }, { nom: "R+3", altitude: 9 }];
    r.noeuds.push({ id: "N1", nom: "Pied de colonne", type: "noeud", etage: 0, hauteur: 0, x: 220, y: yNiv(0) });
    const lgt = (id, et, nom, app, nb, x) => ({ id, nom, type: "groupe", etage: et, hauteur: 0, nombre: nb, logement: true, appareils: { ...app }, x, y: yNiv(et) });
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
      r.noeuds.push(lgt("N" + n, et, "T3", T3, 2, 60));
      r.troncons.push({ id: "T" + t++, de: amont, vers: "N" + n++, longueur: 6, emplacement: "distribution" });
      r.noeuds.push(lgt("N" + n, et, "T4", T4, 1, 400));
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
    mode: m => montrerMode(m),
    message,
    resume: n => {
      const parts = [];
      for (const a of D.APPAREILS) { const nb = Number((n.appareils || {})[a.id]) || 0; if (nb) parts.push((nb > 1 ? nb + " " : "") + a.court); }
      return parts.join(" ") || "aucun appareil";
    },
    nouveauGroupe: n => {
      const nb = reseau.noeuds.filter(x => x.type === "groupe").length + 1;
      Object.assign(n, { nom: "Logement " + nb, nombre: 1, logement: true, appareils: { ...LOGT } });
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
    critique: () => montrerCritique && resultat && resultat.critique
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
    resultat = D.calculer(reseau);
    syn.dessiner();
    resultats();
    resultatSelection();
    if (sauver) memoriser();
  }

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
    $("chiffres").innerHTML =
      chiffre(s ? `${fmt(s.q, 2)} l/s` : "-", "débit de pointe au compteur") +
      chiffre(s ? `${fmt(s.q * 3.6, 2)} m³/h` : "-", "soit") +
      chiffre(s ? String(s.x + s.chasses) : "-", "appareils raccordés") +
      chiffre(pire ? `${fmt(pire.p, 2)} bar` : "-", pire ? `pression la plus basse : ${esc(pire.nom)}` : "pression la plus basse");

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
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : posez des logements sur le synoptique.</td></tr></tbody>`;

    let g = `<thead><tr><th>Élément</th><th>Niveau</th><th>Altitude (m)</th><th>P pointe (bar)</th><th>P statique (bar)</th><th>Contrôle</th></tr></thead><tbody>`;
    for (const n of reseau.noeuds) {
      const x = r.noeuds[n.id];
      if (!x || n.type === "noeud") continue;
      const et = (p.etages[n.etage] || {}).nom || "";
      const ctl = [];
      if (n.type === "groupe" && n.logement && p.usage === "habitation") ctl.push(x.p >= D.P_LOGEMENT_MIN ? "≥ 1 bar" : "< 1 bar");
      if (n.type === "groupe" && x.pStat > D.P_STAT_MAX) ctl.push("réducteur");
      const cl = alerteDe(n.id) || "";
      g += `<tr class="clic" data-n="${n.id}"><td>${esc(n.nom || n.id)}${n.nombre > 1 ? " (× " + n.nombre + ")" : ""}</td><td class="g">${esc(et)}</td><td>${fmt(x.z, 1)}</td>
        <td class="${cl}">${fmt(x.p, 2)}</td><td>${fmt(x.pStat, 2)}</td><td class="g ${cl}">${ctl.join(", ")}</td></tr>`;
    }
    $("tabNoeuds").innerHTML = g + "</tbody>";
    $("bilan").innerHTML = BILAN.html(r.critique, { vrd: false, nom: nomNoeud, ico: CHARTE.ico });
    $("hypotheses").innerHTML = r.hypotheses.map(t => `<li>${esc(t)}</li>`).join("");

    resumer(s, pire, al);
    $("transmission").innerHTML = s
      ? `Débit de pointe à transmettre au chargé d'affaires VRD : <b>${fmt(s.q, 2)} l/s</b> (${fmt(s.q * 3.6, 2)} m³/h), au compteur, pour ${s.x + s.chasses} appareils.`
      : "Le débit de pointe apparaît dès qu'un appareil est relié au compteur.";
  }

  /* ---------------- chemin critique : surlignage sur le synoptique, bascule, bilan */
  let montrerCritique = true;
  try { montrerCritique = localStorage.getItem("calculette_ef_critique") !== "0"; } catch (e) { /* rien */ }
  $("bCritique").setAttribute("aria-pressed", String(montrerCritique));
  $("bCritique").addEventListener("click", () => {
    montrerCritique = !montrerCritique;
    $("bCritique").setAttribute("aria-pressed", String(montrerCritique));
    try { localStorage.setItem("calculette_ef_critique", montrerCritique ? "1" : "0"); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  $("bVoirCritique").addEventListener("click", () => {
    if (!montrerCritique) $("bCritique").click();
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

  /* ---------------- panneau de sélection */
  /* Champ du panneau de sélection, à la charte (.fld) ; l'explication passe dans une bulle (i). */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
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
      champ("Emplacement", `<select data-t="emplacement"><option value="distribution" ${t.emplacement !== "colonne" ? "selected" : ""}>Distribution</option><option value="colonne" ${t.emplacement === "colonne" ? "selected" : ""}>Colonne</option></select>`, "emplacement") +
      champ("Matériau", `<select data-t="materiau">${optionsMateriau(t.materiau || "", true)}</select>`, null, true) +
      champ("Diamètre", `<select data-t="diForce">${tubes}</select>`, null, true) +
      `</div><div id="selRes"></div></section>`;
  }

  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : choisissez l'outil "Logement ou appareils" puis cliquez dans une bande de niveau ; le logement est relié à l'élément sélectionné (ou au compteur). Un nœud sert de té ou de pied de colonne. Glisser un élément le déplace ; glisser le fond déplace la vue ; la molette zoome ; Suppr efface la sélection.</p>`;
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
      const etages = reseau.parametres.etages.map((e, i) => `<option value="${i}" ${n.etage === i ? "selected" : ""}>${esc(e.nom)}</option>`).join("");
      let h = `<section class="sel-bloc"><h3>${n.type === "source" ? "Point d'alimentation" : n.type === "groupe" ? "Logement ou groupe d'appareils" : "Nœud"}</h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true);
      if (n.type !== "source") h += champ("Type", `<select data-n="type"><option value="groupe" ${n.type === "groupe" ? "selected" : ""}>Appareils</option><option value="noeud" ${n.type === "noeud" ? "selected" : ""}>Nœud</option></select>`);
      h += champ("Niveau", `<select data-n="etage">${etages}</select>`) +
        champ("Hauteur (m)", `<input type="number" step="0.1" data-n="hauteur" value="${n.hauteur || 0}">`, "hauteur");
      if (n.type === "groupe") h += champ("Nombre", `<input type="number" min="1" step="1" data-n="nombre" value="${n.nombre || 1}">`, "nombre");
      h += `</div>`;
      if (n.type === "source") h += `<p class="hint">Les pressions au compteur se règlent dans l'onglet Projet et hypothèses.</p>`;
      if (n.type === "groupe") {
        const app = n.appareils || {};
        const presents = D.APPAREILS.filter(a => Number(app[a.id]) > 0), absents = D.APPAREILS.filter(a => !(Number(app[a.id]) > 0));
        const total = presents.reduce((s, a) => s + Number(app[a.id]), 0);
        h += `<label class="case" style="margin-top:12px"><input type="checkbox" data-n="logement" ${n.logement ? "checked" : ""}> <span data-aide="logement">Entrée de logement</span></label></section>` +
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
      if (n.type !== "source") h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (inp.type === "checkbox") n[k] = inp.checked;
        else if (k === "etage") { n.etage = Number(inp.value); n.y = yNiv(n.etage); }
        else if (k === "nombre") n.nombre = Math.max(1, Math.round(Number(inp.value) || 1));
        else if (k === "hauteur") n.hauteur = Number(inp.value) || 0;
        else if (k === "type") { n.type = inp.value; if (n.type === "groupe") Object.assign(n, { nombre: n.nombre || 1, appareils: n.appareils || { ...LOGT }, logement: n.logement ?? true }); recalculer(); panneau(); return; }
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
      el.querySelector("[data-bibli]").addEventListener("click", () => ouvrirBibli(n));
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
    rendreBibli();
    $("dlgAppareils").showModal();
  }
  function rendreBibli() {
    const n = bibliNoeud, app = n.appareils || {}, simp = reseau.parametres.methode === "simplifiee";
    $("bibliCible").textContent = n.nom || n.id;
    $("bibliCorps").innerHTML = APPAREILS_SVG.FAMILLES.map(([fam, ids]) => `<section class="stats-groupe"><h3>${esc(fam)}</h3><div class="bibli-grille">` +
      ids.map(id => D.APPAREILS.find(a => a.id === id)).filter(Boolean).map(a => {
        const v = Number(app[a.id]) || 0;
        return `<div class="app-carte${v ? " pris" : ""}">
          <button type="button" class="app-choix" data-plus-bibli="${a.id}" title="Ajouter : ${esc(a.nom)}">
            <span class="app-ico">${APPAREILS_SVG.svg(a.id, 40)}</span><span class="app-carte-nom">${esc(a.nom)}</span>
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
    if (p) pasBibli(p.dataset.plusBibli, 1); else if (m) pasBibli(m.dataset.moinsBibli, -1);
  });
  $("btnBibliFermer").addEventListener("click", () => $("dlgAppareils").close());
  $("btnBibliFin").addEventListener("click", () => $("dlgAppareils").close());

  // Redessine le panneau sans perdre l'endroit où l'on était dans la colonne
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; }

  function lierTroncon(el, t) {
    el.querySelectorAll("[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t;
      if (k === "longueur") t.longueur = Math.max(0, Number(inp.value) || 0);
      else if (k === "materiau") { t.materiau = inp.value || undefined; delete t.diForce; recalculer(); panneau(); return; }
      else if (k === "diForce") { if (inp.value) t.diForce = Number(inp.value); else delete t.diForce; }
      else t[k] = inp.value;
      recalculer();
    }));
  }

  function resultatSelection() {
    const div = $("selRes");
    if (!div || !syn.sel) return;
    let t = null;
    if (syn.sel.type === "troncon") t = reseau.troncons.find(x => x.id === syn.sel.id);
    else t = reseau.troncons.find(x => x.vers === syn.sel.id);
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
    $("pMateriau").innerHTML = optionsMateriau(p.materiau, false);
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
  const lies = { pMethode: "methode", pMateriau: "materiau", pUsage: "usage", pMin: "pMin", pStat: "pStat", pSing: "singulieres" };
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

  /* ---------------- modes et fichiers */
  const AIDES = {
    selection: "Clic : sélectionner. Glisser : déplacer. Molette : zoom.",
    groupe: "Clic dans une bande de niveau : nouveau logement relié à la sélection.",
    noeud: "Clic dans le vide : nouveau nœud relié à la sélection.",
    relier: "Cliquez le départ, puis l'arrivée."
  };
  function montrerMode(m) {
    document.querySelectorAll(".outils [data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    $("aideMode").textContent = AIDES[m];
  }
  document.querySelectorAll(".outils [data-mode]").forEach(b => b.addEventListener("click", () => { syn.choisirMode(b.dataset.mode); montrerMode(b.dataset.mode); }));
  $("bCadrer").addEventListener("click", () => syn.cadrer());

  function remplacer(r) {
    reseau = r; syn.sel = null;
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
    const s = resultat && resultat.source;
    if (!s) { message("Pas encore de débit de pointe."); return; }
    const texte = `${reseau.projet ? reseau.projet + " : " : ""}débit de pointe eau froide au compteur ${fmt(s.q, 2)} l/s (${fmt(s.q * 3.6, 2)} m³/h), ${s.x + s.chasses} appareils, NF DTU 60.11 P1-1 (août 2013), ${reseau.parametres.methode === "simplifiee" ? "méthode simplifiée (§ 3.3)" : "méthode générale (§ 3.2)"}.`;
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
    if (s) n.chiffresCles([[fmt(s.q, 2), "l/s", "débit de pointe au compteur"], [fmt(s.q * 3.6, 2), "m³/h", "débit de pointe"], [String(s.x + s.chasses), "", "appareils raccordés"], [pire ? fmt(pire.p, 2) : "-", "bar", pire ? "pression la plus basse : " + pire.nom : "pression la plus basse"]]);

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
    const groupes = reseau.noeuds.filter(x => x.type === "groupe");
    n.tableau(["Logement ou local", "Niveau", "Nombre", "Appareils (par unité)", "Σ q (l/s)", simp ? "Σ Lu" : "Σ coef."],
      groupes.map(g => {
        const app = D.APPAREILS.filter(x => Number((g.appareils || {})[x.id]) > 0);
        const sq = app.reduce((t, x) => t + x.q * g.appareils[x.id], 0);
        const lu = app.reduce((t, x) => t + (x.lu || 0) * g.appareils[x.id], 0);
        const co = app.reduce((t, x) => t + (x.coef || 0) * g.appareils[x.id], 0);
        return [g.nom, (p.etages[g.etage] || {}).nom || "", String(g.nombre || 1), app.map(x => `${g.appareils[x.id]} ${x.nom.toLowerCase()}`).join(", "), fmt(sq, 2), simp ? String(lu) : fmt(co, 1)];
      }), { droite: [2, 4, 5], largeurs: [17, 10, 9, 42, 11, 11], legende: "Σ q : somme des débits du tableau 1 pour une unité ; " + (simp ? "Σ Lu : unités de charge du tableau 3." : "Σ coef. : coefficients du tableau 2.") });

    n.titre1("Synoptique");
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), "Synoptique du réseau : tronçon, diamètre, débit de calcul et vitesse ; pression au débit de pointe à l'entrée de chaque logement.");

    n.titre1("Résultats", true);
    n.titre2("Tronçons");
    const lignesT = reseau.troncons.map(t => [t, r.troncons[t.id]]).filter(([, x]) => x && !x.vide).map(([t, x]) => [
      t.id, `${nomNoeud(t.de)} vers ${nomNoeud(t.vers)}`, String(x.x + x.chasses), simp ? String(x.luTotal) : fmt(x.y, 3), fmt(x.q, 2),
      x.tube ? `${D.MATERIAUX[x.materiau].nom} ${x.tube}` : "hors tableau", fmt(x.di, 1), fmt(x.v, 2), fmt(x.longueur, 1), fmt(x.dp / 100, 0)]);
    n.tableau(["Tronçon", "De, vers", "App.", simp ? "Σ Lu" : "y", "Q (l/s)", "Tube", "di (mm)", "v (m/s)", "L (m)", "ΔP (mbar)"], lignesT,
      { droite: [2, 3, 4, 6, 7, 8, 9], largeurs: [8, 22, 6, 7, 8, 18, 8, 8, 7, 8], legende: "App. : appareils en aval ; Q : débit de calcul ; ΔP : pertes linéaires et singulières du tronçon." });
    n.titre2("Pressions");
    const lignesN = reseau.noeuds.filter(x => x.type === "groupe" && r.noeuds[x.id]).map(g => {
      const x = r.noeuds[g.id];
      const ctl = [];
      if (g.logement && p.usage === "habitation") ctl.push(x.p >= D.P_LOGEMENT_MIN ? "≥ 1 bar" : "**< 1 bar**");
      if (x.pStat > D.P_STAT_MAX) ctl.push("**réducteur**");
      return [g.nom, (p.etages[g.etage] || {}).nom || "", fmt(x.z, 1), fmt(x.p, 2), fmt(x.pStat, 2), ctl.join(", ")];
    });
    n.tableau(["Logement ou local", "Niveau", "Altitude (m)", "P pointe (bar)", "P statique (bar)", "Contrôle (§ 3.1)"], lignesN, { droite: [2, 3, 4], largeurs: [22, 12, 13, 15, 15, 23] });
    BILAN.note(n, r.critique, { vrd: false, nom: nomNoeud });
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Conclusion");
    if (s) n.encadre(`débit de pointe d'eau froide au compteur de **${fmt(s.q, 2)} l/s** (${fmt(s.q * 3.6, 2)} m³/h) pour ${s.x + s.chasses} appareils, transmis au lot VRD pour le dimensionnement du branchement et du réseau extérieur.` + (al.length ? "" : " Les vitesses et les pressions respectent le § 3.1 du NF DTU 60.11 P1-1."), "Retenu", "ok");
    n.ouvrir();
  }
  $("bNote").addEventListener("click", () => { if (!resultat || !reseau.troncons.length) { message("Rien à mettre dans la note : saisissez d'abord le réseau."); return; } noteCVC(); });

  /* ---------------- charte des outils B27 : pastilles, synthèse, à propos, aides */
  function resumer(s, pire, al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    p.push(s ? { etat: "ok", ico: "goutte", texte: `${fmt(s.q, 2)} l/s`, titre: "Débit de pointe au compteur" } : { etat: "attente", ico: "goutte", texte: "Débit de pointe", titre: "Pas encore d'appareil relié au compteur", onglet: "reseau" });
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
    L.push(`Débit de pointe au compteur : ${fmt(s.q, 2)} l/s (${fmt(s.q * 3.6, 2)} m³/h), ${s.x + s.chasses} appareils.`);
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
    pmin: { titre: "Pression à l'heure de pointe", texte: "<p>Pression disponible au compteur pendant la pointe de consommation, donnée par le distributeur d'eau. C'est d'elle que partent les pressions calculées à chaque logement.</p>" },
    pstat: { titre: "Pression statique", texte: "<p>Pression au compteur sans puisage. Elle sert au contrôle des 4 bar du § 3.1 : au-delà, un réducteur de pression est à prévoir.</p>" },
    emplacement: { titre: "Emplacement du tronçon", texte: "<p>Vitesse de calcul de la méthode générale (§ 3.1) : 2 m/s en distribution, 1,5 m/s en colonne montante.</p>" },
    hauteur: { titre: "Hauteur", texte: "<p>Hauteur du point au-dessus du plancher de son niveau, en mètres. Elle compte dans le dénivelé depuis le compteur.</p>" },
    nombre: { titre: "Nombre", texte: "<p>Logements ou groupes identiques desservis depuis ce point : les appareils saisis sont multipliés par ce nombre.</p>" },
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
  montrerMode("selection");
  recalculer(false);
  panneau();
  let cadre = false;
  CHARTE.initOnglets("calculette_ef_cvc_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });
})();
