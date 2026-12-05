// Tests de la vue du dessus du synoptique (VRD) : node tests/test_synoptique.js
// Disposition automatique de réseaux tirés au hasard : aucun chevauchement, traits à angle droit,
// arbre inchangé ; reprise des réseaux tracés sur l'ancienne bande de terrain.
const assert = require("assert");
const { Synoptique } = require("../src/synoptique.js");
const E = require("../src/en805.js");
const IA = require("../src/api_ia.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
// Le synoptique sans page : seules les méthodes de géométrie servent ici.
const syn = (reseau, plan = true) => Object.assign(Object.create(Synoptique.prototype), { o: { reseau: () => reseau, plan, nomGroupe: "bâtiment" } });
const droits = r => r.troncons.every(t => { const a = r.noeuds.find(x => x.id === t.de), b = r.noeuds.find(x => x.id === t.vers); return (a.x === b.x) !== (a.y === b.y); });

let graine = 12345;
const alea = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
function hasard(nb, maxFils) {
  const r = { parametres: { materiau: "pe11", k: 0.4, singulieres: 0, vMax: 1.5, pMin: 3, pStat: 4, pCompteur: 0.3, pAppareils: 0.2, diBranchement: 0 },
    noeuds: [{ id: "B", nom: "Branchement", type: "source", hauteur: 100 }], troncons: [] };
  const libres = ["B"];
  for (let i = 1; i <= nb; i++) {
    const de = libres[Math.floor(alea() * libres.length)], id = "N" + i;
    r.noeuds.push({ id, nom: "Point " + i, type: "noeud", hauteur: 100 + Math.round(alea() * 50) / 10 });
    r.troncons.push({ id: "T" + i, de, vers: id, longueur: 5 + Math.round(alea() * 80) });
    libres.push(id);
    if (r.troncons.filter(t => t.de === de).length >= maxFils) libres.splice(libres.indexOf(de), 1);
  }
  for (const x of r.noeuds) if (x.type === "noeud" && !r.troncons.some(t => t.de === x.id)) Object.assign(x, { type: "groupe", nom: "Bât " + x.id, debit: 0.5 + alea(), pRequise: 2 });
  return r;
}

test("2 000 réseaux au hasard disposés en plan : rien ne se chevauche, traits à angle droit", () => {
  for (let i = 0; i < 2000; i++) {
    const r = hasard(1 + Math.floor(alea() * 28), 1 + Math.floor(alea() * 7)), s = syn(r);
    s.disposer();
    const an = [...s.anomalies()];
    assert.deepStrictEqual(an, [], `réseau ${i} : ${an.join(", ")}`);
    assert.ok(droits(r), `réseau ${i} : trait oblique ou nul`);
    assert.ok(r.noeuds.every(x => x.x % 10 === 0 && x.y % 10 === 0 && x.etage === 0), "sur la grille");
    for (const x of r.noeuds) assert.ok(r.troncons.filter(t => t.de === x.id).length <= (x.type === "source" ? 4 : 3));
  }
});
test("disposer ne change pas le calcul : mêmes pressions livrées, reports de longueur nulle", () => {
  for (let i = 0; i < 200; i++) {
    const r = hasard(12, 6), avant = E.calculer(JSON.parse(JSON.stringify(r)));
    const k = syn(r).disposer(), apres = E.calculer(r);
    assert.strictEqual(r.troncons.filter(t => t.coude && t.longueur === 0).length, k);
    for (const b of r.noeuds.filter(x => x.type === "groupe")) assert.ok(Math.abs(avant.noeuds[b.id].p - apres.noeuds[b.id].p) < 1e-9, b.id);
  }
});
test("exemple de la page VRD, sans coordonnées : disposé en plan", () => {
  const r = IA.completerVRD ? IA.completerVRD(IA.exempleVRD()).reseau : IA.exempleVRD();
  const s = syn(r);
  assert.strictEqual(s.disposer(), 0);
  assert.strictEqual(s.anomalies().size, 0);
  assert.strictEqual(r.vue, "plan");
  const y = id => r.noeuds.find(x => x.id === id).y;
  assert.ok(y("N1") === y("B") && y("N3") === y("B"), "conduite principale droite");
  assert.ok((y("N2") - y("B")) * (y("N4") - y("B")) < 0, "bâtiments de part et d'autre");
});
test("ancien réseau sur la bande de terrain : gardé s'il tient en plan, redisposé sinon, une seule fois", () => {
  const tient = { parametres: { etages: [{ nom: "Terrain", altitude: 0 }] }, trace: 3,
    noeuds: [{ id: "B", type: "source", x: 0, y: -110 }, { id: "N1", type: "noeud", x: 240, y: -110 }, { id: "N2", type: "groupe", x: 240, y: -70 }],
    troncons: [{ id: "T1", de: "B", vers: "N1", longueur: 5 }, { id: "T2", de: "N1", vers: "N2", longueur: 5 }] };
  assert.strictEqual(syn(tient).normaliser(), false);
  assert.deepStrictEqual(tient.noeuds.map(x => x.y), [-110, -110, -70]);
  const serre = { parametres: {}, trace: 3,
    noeuds: [{ id: "B", type: "source", x: 0, y: -110 }, { id: "N1", type: "noeud", x: 240, y: -110 }, { id: "N2", type: "groupe", x: 240, y: -70 }, { id: "N3", type: "noeud", x: 385, y: -110 }, { id: "N4", type: "groupe", x: 385, y: -70 }],
    troncons: [{ id: "T1", de: "B", vers: "N1", longueur: 5 }, { id: "T2", de: "N1", vers: "N2", longueur: 5 }, { id: "T3", de: "N1", vers: "N3", longueur: 5 }, { id: "T4", de: "N3", vers: "N4", longueur: 5 }] };
  const s = syn(serre);
  assert.ok(s.anomalies().size > 0, "les bâtiments se gênent en plan");
  assert.strictEqual(s.normaliser(), true);
  assert.strictEqual(s.anomalies().size, 0);
  assert.strictEqual(s.normaliser(), false);
});
test("page CVC : les niveaux restent (sans l'option plan)", () => {
  const r = IA.calculerCVC(IA.exempleCVC()).reseau, s = syn(r, false);
  s.disposer();
  assert.strictEqual(r.vue, undefined);
  assert.ok(r.noeuds.some(x => s.niveauDe(x.y) === 3) && r.noeuds.every(x => s.niveauDe(x.y) === (x.etage || 0)));
});

/* Vue par niveaux (page CVC), disposition d'un réseau reçu sans coordonnées. Rien ne doit se
   recouper : le trait commun d'un nœud est une chaîne de coudes reliés par des tronçons de
   longueur nulle, sans trait posé sur un autre. Mêmes cas que dans la calculette ECS. */
const copie = r => JSON.parse(JSON.stringify(r));
// Tous les conflits que le synoptique signalerait en rouge
function conflits(s, res) {
  const tout = new Set();
  for (const t of res.troncons) tout.add("T:" + t.id);
  for (const x of res.noeuds) tout.add("N:" + x.id);
  return s.conflits(null, tout).map(c => c.ids.join(" / ") + " : " + c.texte);
}
// Structure conservée : chaque tronçon d'origine dessert le même nœud avec la même longueur, et part
// de son nœud d'origine ou d'un coude que relie à lui une suite de tronçons de longueur nulle.
function structureConservee(avant, apres) {
  const T = Object.fromEntries(apres.troncons.map(t => [t.id, t]));
  const amont = id => apres.troncons.find(u => u.vers === id);
  for (const t0 of avant.troncons) {
    const t = T[t0.id];
    assert.ok(t && t.vers === t0.vers && t.longueur === t0.longueur, t0.id + " inchangé");
    let de = t.de;
    for (let c = amont(de); de !== t0.de && c && c.coude && c.longueur === 0; c = amont(de)) de = c.de;
    assert.strictEqual(de, t0.de, t0.id + " part de " + t0.de + " ou d'un coude qui en dépend");
  }
  assert.strictEqual(apres.troncons.length - avant.troncons.length, apres.noeuds.length - avant.noeuds.length, "un tronçon par coude ajouté");
  const ids = new Set(avant.troncons.map(t => t.id));
  for (const t of apres.troncons) if (!ids.has(t.id)) assert.ok(t.coude && t.longueur === 0, t.id + " ajouté : coude de longueur nulle");
}
// Nœud dont deux fils traversent son niveau (leur sous-arbre monte au-dessus et descend en dessous) :
// avec des bandes de niveau et des colonnes droites, le trait commun recoupe forcément la branche de
// l'un d'eux, qui va du haut au bas de la bande
function deuxTraversees(res) {
  const F = {}, N = Object.fromEntries(res.noeuds.map(x => [x.id, x])), H = {}, B = {};
  for (const x of res.noeuds) F[x.id] = [];
  for (const t of res.troncons) F[t.de].push(N[t.vers]);
  const et = x => { let hh = x.etage, b = hh; for (const m of F[x.id]) { et(m); hh = Math.max(hh, H[m.id]); b = Math.min(b, B[m.id]); } H[x.id] = hh; B[x.id] = b; };
  et(res.noeuds[0]);
  const trav = (m, L) => m.etage > L ? B[m.id] < L : m.etage < L ? H[m.id] > L : H[m.id] > L && B[m.id] < L;
  return res.noeuds.some(x => F[x.id].filter(m => trav(m, x.etage)).length >= 2);
}
// Réseau construit nœud par nœud : N(id, niveau, type, nom), L(de, vers)
function construit(f, nbNiv = 5) {
  const noeuds = [], troncons = [];
  let k = 0;
  const N = (id, etage, type = "noeud", nom = "") => { noeuds.push({ id, type, nom, etage, ...(type === "groupe" ? { appareils: { lavabo: 1, douche: 1, wc: 1 } } : {}) }); return id; };
  const L = (de, vers) => troncons.push({ id: "T" + (++k), de, vers, longueur: 2 + (k % 5) });
  f(N, L);
  return { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
}
/* Cas du défaut constaté le 2026-12-05 (réseau d'un château réhabilité, 32 éléments signalés) : un
   départ général dessert, au même niveau, plusieurs pieds de colonne qui montent chacun sur
   plusieurs étages, où ils se ramifient. Les colonnes et les tuiles des étages se chevauchaient. */
function chateau() {
  const etages = ["Sous-sol", "RDC", "R+1", "R+2", "R+3"].map((nom, i) => ({ nom, altitude: 3 * i }));
  const noeuds = [{ id: "S", type: "source", nom: "Compteur", etage: 0 }, { id: "D", type: "noeud", nom: "Départ général en plafond du sous-sol", etage: 0 }];
  const troncons = [];
  let k = 0;
  const lien = (de, vers) => troncons.push({ id: "T" + (++k), de, vers, longueur: 2 + (k % 7) });
  const noeud = (id, etage, nom = "") => { noeuds.push({ id, type: "noeud", nom, etage }); return id; };
  const groupe = (id, etage, extra = {}) => { noeuds.push(Object.assign({ id, type: "groupe", nom: "Groupe " + id, etage, appareils: { lavabo: 1, douche: 1, wc: 1 } }, extra)); return id; };
  lien("S", "D");
  lien("D", groupe("Gcuisine", 1));
  for (const col of ["O", "E", "C"]) {
    const pied = noeud(col + "0", 0, "Pied de colonne " + col);
    lien("D", pied);
    let bas = pied;
    for (let e = 1; e <= (col === "C" ? 4 : 3); e++) {
      const haut = noeud(col + e, e);
      lien(bas, haut);
      if (e === 1) { lien(pied, groupe(col + "bar", 1)); lien(haut, groupe(col + "a1", 1)); lien(haut, groupe(col + "b1", 1)); }
      if (e === 2) {
        const circ = noeud(col + "circ", 2, "Circulation " + col);
        lien(haut, circ); lien(haut, groupe(col + "sdb", 2));
        const entree = noeud(col + "ent", 2, "Entrée chambre " + col);
        lien(circ, entree); lien(entree, groupe(col + "wc", 2, { seul: true, appareils: { wc: 1 } })); lien(entree, groupe(col + "sdb2", 2));
        lien(circ, groupe(col + "ch", 2));
      }
      if (e === 3 && col !== "C") {
        const rangee = noeud(col + "rang", 3, "Rangée " + col);
        lien(haut, rangee);
        for (let g = 1; g <= (col === "O" ? 4 : 5); g++) lien(rangee, groupe(col + "d" + g, 3));
      }
      if (e === 3 && col === "C") lien(haut, groupe("Clinge", 3, { seul: true, appareils: { evier: 1 } }));
      if (e === 4) lien(haut, groupe("Csuite", 4));
      bas = haut;
    }
  }
  return { parametres: { etages }, noeuds, troncons };
}
test("niveaux, cas du défaut : plusieurs colonnes montantes au même niveau, rien ne se recoupe", () => {
  const avant = chateau(), r = copie(avant), s = syn(r, false);
  s.disposer();
  assert.deepStrictEqual(conflits(s, r), []);
  assert.ok(r.noeuds.every(x => Number.isFinite(x.x) && Number.isFinite(x.y) && x.x % 10 === 0), "sur la grille");
  structureConservee(avant, r);
  const N = id => r.noeuds.find(x => x.id === id);
  for (const col of ["O", "E", "C"]) for (let e = 1; e <= (col === "C" ? 4 : 3); e++) assert.strictEqual(N(col + e).x, N(col + "0").x, "colonne " + col + " droite");
});
test("niveaux, cas du défaut : disposer ne change pas le calcul", () => {
  const r = IA.completerCVC(chateau()).reseau, avant = IA.calculerCVC(copie(r)).resultat;
  syn(r, false).disposer();
  const apres = IA.calculerCVC(r).resultat;
  for (const id of Object.keys(avant.troncons)) for (const k of ["q", "di", "v", "j", "dp"]) { assert.ok(avant.troncons[id][k] != null, id + " " + k); assert.strictEqual(apres.troncons[id][k], avant.troncons[id][k], id + " " + k); }
  for (const id of Object.keys(avant.noeuds)) assert.ok(Math.abs(avant.noeuds[id].p - apres.noeuds[id].p) < 1e-9, id);
});
test("niveaux : trois bouts de ligne autour d'un compteur, à gauche, au-dessus (son nom est dessous), puis à droite, sans coude", () => {
  const r = { parametres: { etages: [{ nom: "RDC", altitude: 0 }] }, noeuds: [{ id: "S", type: "source", nom: "Compteur du pavillon (local ménage)", etage: 0 }, ...[1, 2, 3].map(i => ({ id: "G" + i, type: "groupe", nom: "G" + i, etage: 0 }))], troncons: [1, 2, 3].map(i => ({ id: "T" + i, de: "S", vers: "G" + i, longueur: 3 })) };
  const s = syn(r, false);
  assert.strictEqual(s.disposer(), 0);
  assert.deepStrictEqual(conflits(s, r), []);
  const N = id => r.noeuds.find(x => x.id === id), S = N("S");
  assert.ok(N("G1").x < S.x && N("G1").y === S.y && N("G2").x === S.x && N("G2").y < S.y && N("G3").x > S.x && N("G3").y === S.y);
});
test("niveaux, 100 réseaux tirés au hasard (jusqu'à 70 nœuds, 6 niveaux) : rien ne se recoupe", () => {
  let g = 12345;
  const h = () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let essai = 0; essai < 100; essai++) {
    const nbNiv = 1 + Math.floor(h() * 6), nb = 3 + Math.floor(h() * 70);
    const noeuds = [{ id: "S", type: "source", nom: h() < 0.5 ? "Compteur" : "Compteur général du bâtiment principal", etage: Math.floor(h() * nbNiv) }], troncons = [];
    for (let i = 1; i < nb; i++) {
      const peres = noeuds.filter(x => x.type !== "groupe"), p = peres[Math.floor(h() * peres.length)];
      const sous = p.etage < noeuds[0].etage, t = h();
      // les branches montent, ou descendent une fois sous le compteur sans y revenir
      let e = p.etage;
      if (!sous && t < 0.25) e = Math.min(nbNiv - 1, e + 1); else if (!sous && t < 0.29) e = Math.min(nbNiv - 1, e + 2);
      else if (t < 0.33 && p.type === "source" && !noeuds.some(x => x.etage < p.etage)) e = Math.max(0, e - 1);
      const gr = h() < 0.5;
      noeuds.push({ id: "N" + i, type: gr ? "groupe" : "noeud", nom: h() < 0.3 ? "Nœud nommé " + i : "", etage: e, ...(gr && h() < 0.3 ? { seul: true } : {}) });
      troncons.push({ id: "T" + i, de: p.id, vers: "N" + i, longueur: 3 });
    }
    const avant = { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
    const r = copie(avant), s = syn(r, false);
    s.disposer();
    assert.deepStrictEqual(conflits(s, r), [], "essai " + essai);
    structureConservee(avant, r);
  }
});
test("niveaux : trait commun d'un nœud à cinq fils, une chaîne de coudes, aucun tronçon posé sur un autre", () => {
  const avant = construit((N, L) => { N("S", 0, "source", "Compteur"); for (let i = 1; i <= 5; i++) L("S", N("G" + i, 0, "groupe", "G" + i)); });
  const r = copie(avant), s = syn(r, false);
  s.disposer();
  assert.deepStrictEqual(conflits(s, r), []);
  structureConservee(avant, r);
  assert.ok(r.troncons.some(t => t.coude && t.de !== "S"), "au moins un coude part d'un autre coude");
});
test("niveaux : branches qui reviennent sur un niveau déjà occupé (compteur au RDC, distribution en sous-sol ou en combles, tés qui montent et descendent), rien ne se recoupe", () => {
  const cas = [
    construit((N, L) => {
      N("S", 1, "source", "Compteur"); L("S", N("R", 1, "noeud", "Couloir RDC")); for (let i = 1; i <= 3; i++) L("R", N("Gr" + i, 1, "groupe", "Local " + i));
      L("S", N("D", 0, "noeud", "Distribution en sous-sol"));
      for (const c of ["A", "B", "C"]) { L("D", N(c + "0", 0, "noeud", "Pied " + c)); let b = c + "0"; for (let e = 1; e <= 3; e++) { L(b, N(c + e, e)); L(c + e, N(c + "g" + e, e, "groupe", "G" + c + e)); if (e < 3) L(c + e, N(c + "h" + e, e, "groupe", "H" + c + e)); b = c + e; } }
    }),
    construit((N, L) => {
      N("S", 1, "source", "Compteur"); L("S", N("D", 4, "noeud", "Distribution en combles")); L("S", N("Gc", 1, "groupe", "Local technique"));
      for (const c of ["A", "B", "C"]) { L("D", N(c + "4", 4, "noeud", "Tête " + c)); let hh = c + "4"; for (let e = 3; e >= 0; e--) { L(hh, N(c + e, e)); L(c + e, N(c + "g" + e, e, "groupe", "G" + c + e)); if (e % 2) L(c + e, N(c + "h" + e, e, "groupe", "H" + c + e)); hh = c + e; } }
    }),
    construit((N, L) => {
      N("S", 1, "source", "Compteur"); let p = "S";
      for (const c of ["A", "B", "C", "D"]) { L(p, N(c, 1, "noeud", "Té " + c)); L(c, N(c + "h", 2)); L(c + "h", N(c + "gh", 2, "groupe", "Haut " + c)); L(c, N(c + "b", 0)); L(c + "b", N(c + "gb", 0, "groupe", "Bas " + c)); p = c; }
    }, 3)
  ];
  for (const [i, avant] of cas.entries()) {
    const r = copie(avant), s = syn(r, false);
    s.disposer();
    assert.deepStrictEqual(conflits(s, r), [], "cas " + (i + 1));
    structureConservee(avant, r);
  }
});
test("niveaux, 200 réseaux tirés sans restriction (les branches montent et redescendent) : rien ne se recoupe, sauf sous un nœud dont deux fils traversent le niveau", () => {
  let g = 777, inevitables = 0;
  const h = () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let essai = 0; essai < 200; essai++) {
    const nbNiv = 1 + Math.floor(h() * 6), nb = 3 + Math.floor(h() * 70);
    const noeuds = [{ id: "S", type: "source", nom: h() < 0.5 ? "Compteur" : "Compteur général du bâtiment principal", etage: Math.floor(h() * nbNiv) }], troncons = [];
    for (let i = 1; i < nb; i++) {
      const peres = noeuds.filter(x => x.type !== "groupe"), p = peres[Math.floor(h() * peres.length)], t = h();
      let e = p.etage;
      if (t < 0.25) e = Math.min(nbNiv - 1, e + 1); else if (t < 0.35) e = Math.max(0, e - 1); else if (t < 0.39) e = Math.min(nbNiv - 1, e + 2); else if (t < 0.42) e = Math.max(0, e - 2);
      const gr = h() < 0.5;
      noeuds.push({ id: "N" + i, type: gr ? "groupe" : "noeud", nom: h() < 0.3 ? "Nœud nommé " + i : "", etage: e, ...(gr && h() < 0.3 ? { seul: true } : {}) });
      troncons.push({ id: "T" + i, de: p.id, vers: "N" + i, longueur: 3 });
    }
    const avant = { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
    const r = copie(avant), s = syn(r, false);
    s.disposer();
    structureConservee(avant, r);
    if (deuxTraversees(avant)) { inevitables++; continue; }
    assert.deepStrictEqual(conflits(s, r), [], "essai " + essai);
  }
  assert.ok(inevitables < 40, inevitables + " réseaux à deux traversées sous un même nœud");
});
console.log(`${n} tests passés`);
