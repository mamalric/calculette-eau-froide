/* Synoptique de saisie : éditeur graphique minimaliste d'un réseau ramifié, en SVG.
   Commun aux calculettes CVC et VRD. Il ne calcule rien : il dessine le réseau qu'on lui
   donne, avec les étiquettes et les couleurs que la page lui fournit, et rend la main à la
   page à chaque modification.
   Gestes : clic pour sélectionner, glisser un élément pour le déplacer, glisser le fond pour
   se déplacer, molette pour zoomer. En mode "Ajouter", un clic dans le vide pose un nouvel
   élément relié à l'élément sélectionné. En mode "Relier", cliquer le départ puis l'arrivée.
   Les niveaux (bandes horizontales) donnent l'altitude : un élément posé dans une bande prend
   le niveau de cette bande. */
(function (racine) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const H = 150;        // hauteur d'une bande de niveau, en unités du dessin
  const GRILLE = 10;
  const GROUPE = { l: 132, h: 44 };

  function el(nom, attrs, parent) {
    const e = document.createElementNS(NS, nom);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }
  const arrondi = v => Math.round(v / GRILLE) * GRILLE;

  class Synoptique {
    /* options : reseau() rend le réseau courant ; modifie() est appelé après une modification ;
       selection(sel) après un changement de sélection ; etiquette(troncon) rend
       { lignes: [..], niveau: "ok" | "moyenne" | "haute" | null } ; etatNoeud(noeud) rend
       { niveau, texte } ; resume(noeud) rend le texte court d'un groupe ; nouveauGroupe(n)
       complète un groupe neuf ; nouveauTroncon(t, de, vers) complète un tronçon neuf. */
    constructor(svg, options) {
      this.svg = svg; this.o = options;
      this.mode = "selection";
      this.sel = null;          // { type: "noeud" | "troncon", id }
      this.vue = { x: -60, y: -500, l: 1000, h: 560 };
      this.depart = null;       // départ d'un lien en mode Relier
      this.geste = null;
      svg.setAttribute("tabindex", "0");
      svg.addEventListener("pointerdown", e => this.appui(e));
      svg.addEventListener("pointermove", e => this.glisse(e));
      svg.addEventListener("pointerup", e => this.relache(e));
      svg.addEventListener("pointercancel", () => { this.geste = null; });
      svg.addEventListener("wheel", e => this.molette(e), { passive: false });
      svg.addEventListener("keydown", e => this.clavier(e));
      new ResizeObserver(() => this.dessiner()).observe(svg);
    }

    get reseau() { return this.o.reseau(); }
    nbNiveaux() { return Math.max(1, (this.reseau.parametres.etages || []).length); }
    yNiveau(i) { return -(i * H + H / 2); }
    niveauDe(y) { return Math.max(0, Math.min(this.nbNiveaux() - 1, Math.floor(-y / H))); }

    point(e) {
      const p = this.svg.createSVGPoint();
      p.x = e.clientX; p.y = e.clientY;
      return p.matrixTransform(this.svg.getScreenCTM().inverse());
    }
    noeud(id) { return this.reseau.noeuds.find(n => n.id === id); }
    nouvelId(prefixe, liste) {
      let max = 0;
      for (const x of liste) { const m = /^\D*(\d+)$/.exec(x.id); if (m) max = Math.max(max, +m[1]); }
      return prefixe + (max + 1);
    }

    choisirMode(mode) { this.mode = mode; this.depart = null; this.dessiner(); }
    selectionner(sel) {
      this.sel = sel; this.depart = null;
      this.dessiner();
      if (this.o.selection) this.o.selection(sel);
    }

    cadrer() {
      const ns = this.reseau.noeuds;
      const r = this.svg.getBoundingClientRect();
      const ratio = r.width > 0 && r.height > 0 ? r.height / r.width : 0.55;
      let x0 = 0, x1 = 600, y0 = -this.nbNiveaux() * H, y1 = 0;
      for (const n of ns) { x0 = Math.min(x0, n.x - 100); x1 = Math.max(x1, n.x + 100); }
      x0 -= 90; x1 += 40; y0 -= 20; y1 += 30;
      let l = x1 - x0, h = y1 - y0;
      if (h / l > ratio) l = h / ratio; else h = l * ratio;
      this.vue = { x: x0, y: y0 - (h - (y1 - y0)) / 2, l, h };
      this.dessiner();
    }

    /* ---------------- dessin */
    dessiner() {
      const svg = this.svg, v = this.vue, res = this.reseau;
      const r = svg.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) v.h = v.l * r.height / r.width;
      svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.l} ${v.h}`);
      svg.replaceChildren();
      svg.dataset.mode = this.mode;

      // Bandes de niveau
      const gN = el("g", { class: "niveaux" }, svg);
      const etages = res.parametres.etages || [];
      etages.forEach((et, i) => {
        const y = -(i + 1) * H;
        el("rect", { x: v.x, y, width: v.l, height: H, class: i % 2 ? "bande b2" : "bande" }, gN);
        el("line", { x1: v.x, x2: v.x + v.l, y1: y + H, y2: y + H, class: "plancher" }, gN);
        const t = el("text", { x: v.x + 8, y: y + 16, class: "niveau-nom" }, gN);
        t.textContent = `${et.nom}  (${String(et.altitude).replace(".", ",")} m)`;
      });

      // Tronçons
      const crit = this.o.critique ? this.o.critique() : null;
      const gT = el("g", { class: "troncons" }, svg);
      for (const t of res.troncons) {
        const a = this.noeud(t.de), b = this.noeud(t.vers);
        if (!a || !b) continue;
        const d = `M${a.x} ${a.y} H${b.x} V${b.y}`;
        const et = this.o.etiquette ? this.o.etiquette(t) : { lignes: [t.id], niveau: null };
        const choisi = this.sel && this.sel.type === "troncon" && this.sel.id === t.id;
        const g = el("g", { class: `troncon ${et.niveau || ""} ${choisi ? "choisi" : ""} ${crit && crit.troncons.has(t.id) ? "critique" : ""}`, "data-troncon": t.id }, gT);
        el("path", { d, class: "trace" }, g);
        el("path", { d, class: "prise" }, g);
        // étiquette au milieu du plus long des deux segments
        const lh = Math.abs(b.x - a.x), lv = Math.abs(b.y - a.y);
        let ex, ey, anc = "middle";
        if (lh >= lv) {
          // le trait visible s'arrête au bord d'un groupe : centrer l'étiquette sur ce qui reste
          const bx = b.type === "groupe" && b.y === a.y ? b.x - Math.sign(b.x - a.x) * GROUPE.l / 2 : b.x;
          ex = (a.x + bx) / 2; ey = a.y - 8 - (et.lignes.length - 1) * 12;
        }
        else { ex = b.x + 8; ey = (a.y + b.y) / 2 - (et.lignes.length - 1) * 6; anc = "start"; }
        const tx = el("text", { x: ex, y: ey, "text-anchor": anc, class: "etiquette" }, g);
        et.lignes.forEach((l, i) => {
          const s = el("tspan", { x: ex, dy: i ? 12 : 0, class: i ? "" : "fort" }, tx);
          s.textContent = l;
        });
      }

      // Lien en cours de création
      if (this.depart && this.curseur) {
        const a = this.noeud(this.depart);
        if (a) el("path", { d: `M${a.x} ${a.y} H${this.curseur.x} V${this.curseur.y}`, class: "lien-provisoire" }, svg);
      }

      // Noeuds
      const gG = el("g", { class: "noeuds" }, svg);
      for (const n of res.noeuds) {
        const choisi = this.sel && this.sel.type === "noeud" && this.sel.id === n.id;
        const etat = this.o.etatNoeud ? this.o.etatNoeud(n) : null;
        const g = el("g", { class: `noeud type-${n.type} ${choisi ? "choisi" : ""} ${this.depart === n.id ? "depart" : ""} ${etat && etat.niveau ? etat.niveau : ""} ${crit && crit.noeud === n.id ? "critique" : ""}`,
                            "data-noeud": n.id, transform: `translate(${n.x} ${n.y})` }, gG);
        if (n.type === "source") {
          el("rect", { x: -13, y: -13, width: 26, height: 26, rx: 4, class: "forme" }, g);
          const c = el("text", { x: 0, y: 4.5, "text-anchor": "middle", class: "lettre" }, g); c.textContent = this.o.lettreSource || "C";
          const t = el("text", { x: 0, y: 30, "text-anchor": "middle", class: "nom" }, g); t.textContent = n.nom || "";
          if (etat && etat.texte) { const p = el("text", { x: 0, y: 43, "text-anchor": "middle", class: "info" }, g); p.textContent = etat.texte; }
        } else if (n.type === "groupe") {
          el("rect", { x: -GROUPE.l / 2, y: -GROUPE.h / 2, width: GROUPE.l, height: GROUPE.h, rx: 7, class: "forme" }, g);
          const nb = Math.max(1, Number(n.nombre) || 1);
          const t = el("text", { x: 0, y: -6, "text-anchor": "middle", class: "nom" }, g);
          t.textContent = (nb > 1 ? `${nb} × ` : "") + (n.nom || "");
          const s = el("text", { x: 0, y: 8, "text-anchor": "middle", class: "resume" }, g);
          s.textContent = this.o.resume ? this.o.resume(n) : "";
          if (etat && etat.texte) { const p = el("text", { x: 0, y: 19, "text-anchor": "middle", class: "info" }, g); p.textContent = etat.texte; }
        } else {
          el("circle", { r: 6, class: "forme" }, g);
          el("circle", { r: 14, class: "prise" }, g);
          if (n.nom) { const t = el("text", { x: 9, y: -9, class: "nom petit" }, g); t.textContent = n.nom; }
          if (etat && etat.texte) { const p = el("text", { x: 9, y: 16, class: "info" }, g); p.textContent = etat.texte; }
        }
      }
    }

    /* ---------------- gestes */
    cible(e) {
      const n = e.target.closest("[data-noeud]");
      if (n) return { type: "noeud", id: n.dataset.noeud };
      const t = e.target.closest("[data-troncon]");
      if (t) return { type: "troncon", id: t.dataset.troncon };
      return null;
    }

    appui(e) {
      if (e.button !== 0 && e.button !== 1) return;
      this.svg.focus({ preventScroll: true });
      const p = this.point(e), c = this.cible(e);
      this.svg.setPointerCapture(e.pointerId);
      this.geste = { x0: e.clientX, y0: e.clientY, p0: p, cible: c, bouge: false, vue0: { ...this.vue } };
      if (c && c.type === "noeud" && this.mode === "selection" && e.button === 0) {
        const n = this.noeud(c.id);
        this.geste.decal = { x: n.x - p.x, y: n.y - p.y };
      }
    }

    glisse(e) {
      if (this.depart) { this.curseur = this.point(e); if (!this.geste) this.dessiner(); }
      const g = this.geste;
      if (!g) return;
      if (!g.bouge && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 4) g.bouge = true;
      if (!g.bouge) return;
      if (g.decal) {
        const p = this.point(e), n = this.noeud(g.cible.id);
        n.x = arrondi(p.x + g.decal.x); n.y = arrondi(p.y + g.decal.y);
        this.dessiner();
      } else {
        const r = this.svg.getBoundingClientRect();
        const k = g.vue0.l / r.width;
        this.vue.x = g.vue0.x - (e.clientX - g.x0) * k;
        this.vue.y = g.vue0.y - (e.clientY - g.y0) * k;
        this.dessiner();
      }
    }

    relache(e) {
      const g = this.geste;
      this.geste = null;
      if (!g) return;
      if (g.bouge) {
        if (g.decal) {
          const n = this.noeud(g.cible.id);
          const niv = this.niveauDe(n.y);
          if (niv !== n.etage) n.etage = niv;
          this.selectionner(g.cible);
          this.o.modifie();
        }
        return;
      }
      const c = g.cible, p = g.p0;
      if (this.mode === "relier") {
        if (!c || c.type !== "noeud") { this.depart = null; this.dessiner(); return; }
        if (!this.depart) { this.depart = c.id; this.dessiner(); return; }
        if (this.depart !== c.id) this.relier(this.depart, c.id);
        this.depart = null; this.dessiner();
        return;
      }
      if ((this.mode === "groupe" || this.mode === "noeud") && !c) {
        this.ajouter(this.mode, p);
        return;
      }
      this.selectionner(c);
    }

    molette(e) {
      e.preventDefault();
      const p = this.point(e);
      const k = Math.exp(Math.sign(e.deltaY) * 0.12);
      const l = Math.min(6000, Math.max(200, this.vue.l * k));
      const f = l / this.vue.l;
      this.vue.x = p.x - (p.x - this.vue.x) * f;
      this.vue.y = p.y - (p.y - this.vue.y) * f;
      this.vue.l = l;
      this.dessiner();
    }

    clavier(e) {
      if (e.target !== this.svg) return;
      if ((e.key === "Delete" || e.key === "Backspace") && this.sel) { e.preventDefault(); this.supprimer(this.sel); }
      else if (e.key === "Escape") { this.choisirMode("selection"); this.selectionner(null); if (this.o.mode) this.o.mode("selection"); }
    }

    /* ---------------- modifications */
    ajouter(type, p) {
      const res = this.reseau;
      const n = { id: this.nouvelId("N", res.noeuds), type, x: arrondi(p.x), y: arrondi(p.y), hauteur: 0 };
      n.etage = this.niveauDe(n.y);
      if (type === "groupe" && this.o.nouveauGroupe) this.o.nouveauGroupe(n);
      if (type === "noeud") n.nom = "";
      res.noeuds.push(n);
      // Parent : l'élément sélectionné ; pour un groupe, le point qui l'alimente ; sans
      // sélection, le compteur.
      let parent = this.sel && this.sel.type === "noeud" ? this.noeud(this.sel.id) : null;
      if (this.sel && this.sel.type === "troncon") { const t = res.troncons.find(x => x.id === this.sel.id); parent = t ? this.noeud(t.de) : null; }
      if (parent && parent.type === "groupe") { const t = res.troncons.find(x => x.vers === parent.id); parent = t ? this.noeud(t.de) : null; }
      if (!parent) parent = res.noeuds.find(x => x.type === "source" && x !== n) || null;
      if (parent) this.relier(parent.id, n.id, true);
      // Le nouvel élément est sélectionné : un clic suivant dans le vide pose un frère s'il
      // s'agit d'un groupe (alimenté depuis le même point), un fils s'il s'agit d'un nœud.
      this.sel = { type: "noeud", id: n.id };
      this.dessiner();
      this.o.modifie();
      if (this.o.selection) this.o.selection(this.sel);
    }

    relier(de, vers, silencieux) {
      const res = this.reseau;
      if (res.troncons.some(t => t.vers === vers)) {
        if (!silencieux && this.o.message) this.o.message("Cet élément est déjà alimenté : le réseau doit rester ramifié.");
        return;
      }
      const a = this.noeud(de);
      if (a && a.type === "groupe") {
        if (this.o.message) this.o.message("Un groupe d'appareils est une extrémité : partir d'un nœud ou du compteur.");
        return;
      }
      const t = { id: this.nouvelId("T", res.troncons), de, vers };
      if (this.o.nouveauTroncon) this.o.nouveauTroncon(t, a, this.noeud(vers));
      res.troncons.push(t);
      if (!silencieux) { this.o.modifie(); }
    }

    supprimer(sel) {
      const res = this.reseau;
      if (sel.type === "noeud") {
        const n = this.noeud(sel.id);
        if (!n || n.type === "source") return;
        res.noeuds = res.noeuds.filter(x => x.id !== sel.id);
        res.troncons = res.troncons.filter(t => t.de !== sel.id && t.vers !== sel.id);
      } else res.troncons = res.troncons.filter(t => t.id !== sel.id);
      this.selectionner(null);
      this.o.modifie();
    }
  }

  Synoptique.HAUTEUR_NIVEAU = H;
  racine.Synoptique = Synoptique;
})(this);
