/* Bilan de pression au point le plus défavorisé, commun aux volets CVC et VRD : cascade des pressions
   (départ, chaque cause de perte, arrivée) et tableau du réseau défavorisé tronçon par tronçon. Le calcul vient
   du moteur (res.critique) ; ici, seulement la mise en forme pour la page et pour la note. Global BILAN. */
(function (racine) {
  "use strict";
  const fmt = (x, d) => x == null || !isFinite(x) ? "-" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mbar = b => fmt(b * 1000, 0);

  /* Étapes de la cascade, en bar : val > 0 ajoute de la pression, val < 0 en retire. */
  function etapes(c, vrd) {
    const L = [];
    if (vrd) {
      L.push({ lib: "Pression au branchement", val: c.pBranchement, type: "depart" });
      if (c.compteur) L.push({ lib: "Compteur", val: -c.compteur, type: "pas" });
      if (c.appareils) L.push({ lib: "Autres appareils", val: -c.appareils, type: "pas" });
    } else L.push({ lib: "Pression au compteur", val: c.pDepart, type: "depart" });
    if (Math.abs(c.dz) > 1e-9) L.push({ lib: c.dz > 0 ? "Dénivelé (montée)" : "Dénivelé (descente)", val: -c.dz, type: "pas" });
    L.push({ lib: "Pertes linéaires", val: -c.lin, type: "pas" });
    if (c.sing > 1e-9) L.push({ lib: "Pertes singulières", val: -c.sing, type: "pas" });
    if (vrd && c.surpression) {
      L.push({ lib: "Sans surpresseur", val: c.p, type: "inter" });
      L.push({ lib: "Surpresseur", val: c.surpression, type: "pas" });
      L.push({ lib: "Pression livrée", val: c.p + c.surpression, type: "fin" });
    } else L.push({ lib: vrd ? "Pression livrée" : "Pression au point", val: c.p, type: "fin" });
    return L;
  }
  const pFinale = (c, vrd) => vrd ? c.p + (c.surpression || 0) : c.p;

  /* Cascade en SVG. couleurs : valeurs CSS (variables de la page) ou couleurs fixes (note imprimée). */
  function cascade(c, vrd, couleurs) {
    const k = couleurs || { depart: "var(--froid)", perte: "var(--moyenne)", gain: "var(--primaire)", ok: "var(--primaire)", ko: "var(--haute)", texte: "var(--encre)", discret: "var(--discret)", ligne: "var(--ligne)" };
    const L = etapes(c, vrd), ok = c.seuil == null || pFinale(c, vrd) + 1e-9 >= c.seuil;
    const H = 26, G = 190, B = 380, D = 80, W = G + B + D, top = 6, h = top + L.length * H + 22;
    let cumul = 0, maxi = c.seuil || 0;
    const barres = L.map(e => {
      let a, b;
      if (e.type === "pas") { a = cumul; b = cumul + e.val; cumul = b; }
      else { a = 0; b = e.val; cumul = e.val; }
      maxi = Math.max(maxi, a, b);
      return { ...e, a, b };
    });
    maxi = Math.max(maxi, 0.1) * 1.05;
    const x = v => G + Math.max(0, v) / maxi * B;
    let s = `<svg class="cascade" viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px" role="img" aria-label="Cascade des pressions jusqu'au point le plus défavorisé" font-family="Inter,Segoe UI,Arial,sans-serif">`;
    barres.forEach((e, i) => {
      const y = top + i * H, couleur = e.type === "depart" || e.type === "inter" ? k.depart : e.type === "fin" ? (ok ? k.ok : k.ko) : e.val < 0 ? k.perte : k.gain;
      const x1 = x(Math.min(e.a, e.b)), x2 = x(Math.max(e.a, e.b));
      s += `<text x="${G - 10}" y="${y + 17}" text-anchor="end" font-size="12" fill="${k.texte}"${e.type !== "pas" ? ' font-weight="700"' : ""}>${esc(e.lib)}</text>`;
      s += `<rect x="${x1.toFixed(1)}" y="${y + 4}" width="${Math.max(1.5, x2 - x1).toFixed(1)}" height="${H - 8}" rx="3" fill="${couleur}"${e.type === "pas" ? ' fill-opacity=".85"' : ""}/>`;
      if (i < barres.length - 1 && barres[i + 1].type === "pas") s += `<line x1="${x(e.b).toFixed(1)}" x2="${x(e.b).toFixed(1)}" y1="${y + H - 4}" y2="${y + H + 4}" stroke="${k.discret}" stroke-dasharray="2 2"/>`;
      const val = e.type === "pas" ? (e.val > 0 ? "+" : "-") + fmt(Math.abs(e.val), 2) : fmt(e.val, 2);
      s += `<text x="${W - 4}" y="${y + 17}" text-anchor="end" font-size="12" fill="${k.texte}"${e.type !== "pas" ? ' font-weight="700"' : ""}>${val} bar</text>`;
    });
    const yb = top + L.length * H;
    s += `<line x1="${G}" x2="${G + B}" y1="${yb}" y2="${yb}" stroke="${k.ligne}"/>`;
    if (c.seuil) {
      const xs = x(c.seuil).toFixed(1);
      s += `<line x1="${xs}" x2="${xs}" y1="${top}" y2="${yb + 4}" stroke="${ok ? k.ok : k.ko}" stroke-width="1.5" stroke-dasharray="5 3"/>`;
      s += `<text x="${xs}" y="${yb + 16}" text-anchor="middle" font-size="11" fill="${ok ? k.ok : k.ko}" font-weight="700">${vrd ? "requis" : "minimum"} ${fmt(c.seuil, 2)} bar</text>`;
    }
    return s + `</svg>`;
  }

  /* Lignes du tableau du réseau défavorisé : point de départ, puis une ligne par tronçon, puis le total. */
  function lignes(c, nom) {
    const L = c.etapes.map(e => [e.troncon, `${nom(e.de)} vers ${nom(e.vers)}`, e.tube || "-", fmt(e.q, 2), fmt(e.v, 2), fmt(e.longueur, 1),
      mbar(e.lin), mbar(e.sing), mbar(e.dz), fmt(e.p, 2)]);
    L.push(["Total", "", "", "", "", fmt(c.longueur, 1), mbar(c.lin), mbar(c.sing), mbar(c.dz), fmt(c.p, 2)]);
    return L;
  }
  const ENTETES = ["Tronçon", "De, vers", "Tube", "Q (l/s)", "v (m/s)", "L (m)", "Linéaires (mbar)", "Singulières (mbar)", "Dénivelé (mbar)", "P aval (bar)"];

  function phrase(c, vrd, nom) {
    const pf = pFinale(c, vrd), part = (v, t) => t > 0 ? Math.round(100 * v / t) : 0;
    const total = c.lin + c.sing + Math.max(0, c.dz) + (vrd ? c.compteur + c.appareils : 0);
    const causes = [["les pertes linéaires", c.lin], ["les pertes singulières", c.sing], ["le dénivelé", Math.max(0, c.dz)]]
      .concat(vrd ? [["le compteur et les appareils", c.compteur + c.appareils]] : []).filter(x => x[1] > 1e-9).sort((a, b) => b[1] - a[1]);
    const t = `Point le plus défavorisé : ${nom(c.noeud)}, ${fmt(pf, 2)} bar${vrd && c.surpression ? " avec le surpresseur" : ""}` +
      (c.seuil != null ? `, pour ${fmt(c.seuil, 2)} bar ${vrd ? "requis" : "au minimum"} (marge ${pf >= c.seuil ? "" : "négative de "}${fmt(Math.abs(pf - c.seuil), 2)} bar)` : "") +
      `. ${fmt(total, 2)} bar sont perdus sur le réseau défavorisé, dont ${causes.map(([l, v]) => `${part(v, total)} % par ${l}`).join(", ")}.`;
    return { texte: t, ok: c.seuil == null || pf + 1e-9 >= c.seuil };
  }

  /* Page : verdict, cascade, tableau (lignes cliquables : data-t). */
  function html(c, o) {
    if (!c) return `<p class="vide" style="margin:0">Le bilan apparaît dès qu'un ${o.vrd ? "bâtiment" : "logement"} est relié ${o.vrd ? "au branchement" : "au compteur"}.</p>`;
    const ph = phrase(c, o.vrd, o.nom);
    const tab = lignes(c, o.nom).map((l, i, t) => `<tr${i < t.length - 1 ? ` class="clic" data-t="${esc(c.etapes[i].troncon)}"` : ' class="tot"'}>` +
      l.map((v, j) => `<td${j === 1 ? ' class="g"' : j === 2 ? ' class="g"' : ""}>${i === t.length - 1 && j === 0 ? "<b>Total</b>" : esc(v)}</td>`).join("") + `</tr>`).join("");
    return `<div class="note ${ph.ok ? "info" : "err"}" style="margin:0 0 14px">${o.ico ? o.ico(ph.ok ? "succes" : "attention", 15) : ""}<span>${esc(ph.texte)}</span></div>` +
      cascade(c, o.vrd) +
      `<div class="tableau" style="margin-top:14px"><table class="res"><thead><tr>${ENTETES.map((e, j) => `<th${j === 1 || j === 2 ? ' class="g"' : ""}>${e}</th>`).join("")}</tr></thead><tbody>${tab}</tbody></table></div>`;
  }

  /* Note de calcul (NoteB27) : titre, phrase, cascade aux couleurs de la charte imprimée, tableau. */
  function note(n, c, o) {
    if (!c) return;
    const ph = phrase(c, o.vrd, o.nom);
    n.titre2("Point le plus défavorisé");
    n.para(ph.texte);
    n.figureSvg(cascade(c, o.vrd, { depart: "#20718f", perte: "#b87a15", gain: "#7da32f", ok: "#7da32f", ko: "#bc3f38", texte: "#1e2220", discret: "#888888", ligne: "#cccccc" }),
      "Cascade des pressions du point d'alimentation jusqu'au point le plus défavorisé.");
    n.tableau(ENTETES, lignes(c, o.nom), { droite: [3, 4, 5, 6, 7, 8, 9], total: true, largeurs: [9, 21, 12, 7, 7, 6, 10, 10, 9, 9],
      legende: "Réseau défavorisé, du point d'alimentation au point le plus défavorisé ; dénivelé positif en montée." });
  }

  racine.BILAN = { etapes, cascade, lignes, phrase, html, note, ENTETES };
})(this);
