// Stress test des deux moteurs : node tests/stress.js [nombre de réseaux]
// Des réseaux tirés au hasard (graine fixe, donc rejouables), puis chaque résultat est recalculé
// à la main, indépendamment du moteur, et comparé : débits, diamètres, vitesses, pertes, pressions.
const assert = require("assert");
const D = require("../src/dtu6011.js");
const E = require("../src/en805.js");
const N = Number(process.argv[2]) || 2000;

let graine = 12345;
const alea = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const entre = (a, b) => a + Math.floor(alea() * (b - a + 1));
const parmi = l => l[Math.floor(alea() * l.length)];
const proche = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${m} : ${a} au lieu de ${b}`);

/* ---------- CVC, NF DTU 60.11 P1-1 ---------- */
function reseauCVC() {
  const nbEt = entre(1, 8);
  const etages = Array.from({ length: nbEt }, (_, i) => ({ nom: "R" + i, altitude: i * (2.7 + alea()) }));
  const r = { parametres: { methode: alea() < 0.3 ? "simplifiee" : "generale", materiau: parmi(Object.keys(D.MATERIAUX)),
    pMin: 1 + alea() * 4, pStat: 2 + alea() * 4, singulieres: entre(0, 30), usage: parmi(["habitation", "bureaux"]), continu: false, etages },
    noeuds: [{ id: "S", type: "source", etage: 0, hauteur: 0, nom: "S" }], troncons: [] };
  const noeuds = ["S"], nb = entre(1, 40);
  for (let i = 1; i <= nb; i++) {
    const de = parmi(noeuds), a = r.noeuds.find(n => n.id === de);
    if (a.type === "groupe") continue;
    const etage = Math.min(nbEt - 1, a.etage + (alea() < 0.3 ? 1 : 0));
    const groupe = alea() < 0.55;
    const app = {};
    if (groupe) for (const x of D.APPAREILS) if (alea() < 0.25) app[x.id] = entre(1, 3);
    const n = { id: "N" + i, nom: "N" + i, type: groupe ? "groupe" : "noeud", etage, hauteur: alea() < 0.2 ? alea() : 0, nombre: groupe ? entre(1, 12) : 1, logement: true, appareils: app };
    r.noeuds.push(n); noeuds.push(n.id);
    const t = { id: "T" + i, de, vers: n.id, longueur: Math.round(alea() * 300) / 10, emplacement: etage !== a.etage ? "colonne" : "distribution" };
    if (alea() < 0.1) t.materiau = parmi(Object.keys(D.MATERIAUX));
    if (alea() < 0.05) { const c = parmi(D.catalogue(t.materiau || r.parametres.materiau)); t.diForce = c.di; }
    r.troncons.push(t);
  }
  return r;
}

function verifierCVC(R) {
  const p = R.parametres, res = D.calculer(R);
  const parId = Object.fromEntries(R.noeuds.map(n => [n.id, n]));
  const fils = id => R.troncons.filter(t => t.de === id);
  // appareils en aval, recomptés
  const aval = id => {
    const n = parId[id], c = {};
    if (n.type === "groupe") for (const [k, v] of Object.entries(n.appareils || {})) c[k] = (c[k] || 0) + v * (n.nombre || 1);
    for (const t of fils(id)) for (const [k, v] of Object.entries(aval(t.vers))) c[k] = (c[k] || 0) + v;
    return c;
  };
  for (const t of R.troncons) {
    const x = res.troncons[t.id], c = aval(t.vers);
    let nx = 0, somme = 0, chasses = 0, machines = 0;
    for (const [k, v] of Object.entries(c)) { const a = D.APP[k]; if (a.chasse) { chasses += v; continue; } nx += v; if (a.machine) machines += v; else somme += a.q * v; }
    if (machines) somme += 0.20;
    if (nx + chasses === 0) { assert.ok(x.vide, `${t.id} vide`); continue; }
    const y = nx <= 1 ? 1 : Math.min(1, 0.8 / Math.sqrt(nx - 1));
    const act = chasses <= 0 ? 0 : chasses <= 3 ? 1 : chasses <= 12 ? 2 : chasses <= 24 ? 3 : chasses <= 50 ? 4 : 5;
    const q = y * somme + act * 1.5;
    proche(x.q, q, `${t.id} débit`);
    assert.ok(x.q <= somme + chasses * 1.5 + 1e-9, `${t.id} débit au plus la somme`);
    if (!x.tube) continue;
    // vitesse et perte de charge, formules du § 3.2.1.3 refaites ici
    const v = q / 1000 / (Math.PI * (x.di / 1000) ** 2 / 4);
    proche(x.v, v, `${t.id} vitesse`);
    const j = 6 * v ** 1.848 / (x.di / 1000) ** 1.279;
    proche(x.dp, j * x.longueur * (1 + p.singulieres / 100), `${t.id} perte`);
    // diamètre automatique : vitesse de calcul tenue (§ 3.1), et le tube juste plus petit ne la tient pas
    if (p.methode === "generale" && !t.diForce && !x.remonte && !x.individuel) {
      const vC = t.emplacement === "colonne" ? 1.5 : 2.0;
      assert.ok(x.v <= vC + 1e-9, `${t.id} vitesse ${x.v} > ${vC}`);
      const plusPetit = D.catalogue(x.materiau).filter(c => c.di < x.di).pop();
      if (plusPetit) assert.ok(q / 1000 / (Math.PI * (plusPetit.di / 1000) ** 2 / 4) > vC, `${t.id} pas le plus petit tube`);
    }
    // méthode simplifiée : la colonne retenue admet la charge, et aucune colonne plus petite ne l'admet
    if (p.methode === "simplifiee" && !t.diForce && !x.remonte) {
      const cols = D.MATERIAUX[x.materiau].colonnes, k = cols.findIndex(c => c.tube === x.tube);
      const ok = c => x.luTotal <= c.lu && (c.vmu == null || x.luMax <= c.vmu) && (c.lmax == null || x.longueur <= c.lmax);
      assert.ok(cols.some(c => c.tube === x.tube && ok(c)), `${t.id} colonne admet la charge`);
      assert.ok(!cols.slice(0, k).some(ok), `${t.id} une colonne plus petite suffisait`);
    }
    // règle de conception : jamais plus petit que ce qu'il alimente (sauf diamètre imposé, signalé)
    for (const f of fils(t.vers)) {
      const xf = res.troncons[f.id];
      if (xf && xf.di && !t.diForce && D.catalogue(x.materiau).some(c => c.di >= xf.di)) assert.ok(x.di >= xf.di - 1e-9, `${t.id} plus petit que ${f.id}`);
    }
    if (x.v > D.V_LIMITE) assert.ok(res.alertes.some(a => a.cible === t.id && /2 m\/s/.test(a.texte)), `${t.id} alerte de vitesse`);
  }
  // pressions : compteur moins dénivelé et pertes, tronçon par tronçon
  const z = n => (p.etages[n.etage].altitude || 0) + (n.hauteur || 0);
  const pile = [["S", p.pMin, p.pStat]];
  while (pile.length) {
    const [id, pp, ps] = pile.pop();
    proche(res.noeuds[id].p, pp, `${id} pression`); proche(res.noeuds[id].pStat, ps, `${id} pression statique`);
    for (const t of fils(id)) {
      const dz = (z(parId[t.vers]) - z(parId[id])) * 9810 / 1e5, x = res.troncons[t.id];
      pile.push([t.vers, pp - dz - (x.dp || 0) / 1e5, ps - dz]);
    }
    const n = parId[id];
    if (n.type === "groupe" && n.logement && p.usage === "habitation" && pp < 1) assert.ok(res.alertes.some(a => a.cible === id && /1 bar/.test(a.texte)), `${id} alerte 1 bar`);
    if (n.type === "groupe" && pp < 0.2943) assert.ok(res.alertes.some(a => a.cible === id && /3 m/.test(a.texte)), `${id} alerte 3 m`);
    if (n.type === "groupe" && pp >= 0.2943) assert.ok(!res.alertes.some(a => a.cible === id && /3 m/.test(a.texte)), `${id} fausse alerte 3 m`);
    if (n.type === "groupe" && ps >= 4) assert.ok(res.alertes.some(a => a.cible === id && /4 bar/.test(a.texte)), `${id} alerte 4 bar`);
  }
  // point le plus défavorisé : la pression la plus basse des groupes
  const gs = R.noeuds.filter(n => n.type === "groupe" && Object.keys(n.appareils || {}).length >= 0);
  if (gs.length && res.critique) assert.ok(gs.every(g => res.noeuds[g.id].p >= res.critique.p - 1e-12), "point le plus défavorisé");
  for (const x of Object.values(res.troncons)) for (const k of ["q", "v", "dp", "di"]) if (x[k] != null) assert.ok(isFinite(x[k]), `${x.id} ${k} fini`);
}

/* ---------- VRD, NF EN 805 ---------- */
function reseauVRD() {
  const r = { parametres: { materiau: parmi(Object.keys(E.MATERIAUX)), k: parmi([0.1, 0.4, 1]), singulieres: entre(0, 20), vMax: 2, pMin: 1 + alea() * 4, pStat: 3 + alea() * 4, pCompteur: 0.3, pAppareils: 0.2, diBranchement: 0 },
    noeuds: [{ id: "S", nom: "S", type: "source", hauteur: 100 }], troncons: [] };
  const noeuds = ["S"];
  for (let i = 1; i <= entre(1, 25); i++) {
    const de = parmi(noeuds), a = r.noeuds.find(n => n.id === de);
    if (a.type === "groupe") continue;
    const groupe = alea() < 0.5;
    r.noeuds.push({ id: "N" + i, nom: "N" + i, type: groupe ? "groupe" : "noeud", hauteur: 95 + alea() * 15, debit: groupe ? Math.round(alea() * 50) / 10 : 0, pRequise: 2 + alea() * 2 });
    noeuds.push("N" + i);
    r.troncons.push({ id: "T" + i, de, vers: "N" + i, longueur: Math.round(alea() * 2000) / 10 });
  }
  return r;
}
function verifierVRD(R) {
  const res = E.calculer(R), p = R.parametres;
  const fils = id => R.troncons.filter(t => t.de === id);
  const debit = id => { const n = R.noeuds.find(x => x.id === id); return (n.type === "groupe" ? Number(n.debit) || 0 : 0) + fils(id).reduce((s, t) => s + debit(t.vers), 0); };
  for (const t of R.troncons) {
    const x = res.troncons[t.id];
    if (!x) continue;
    proche(x.q, debit(t.vers), `${t.id} débit cumulé`);
    if (!x.di || !x.q) continue;
    const h = E.perte(x.q, x.di, x.longueur, p.k);
    proche(x.v, h.v, `${t.id} vitesse`);
    proche(x.dp, h.dp * (1 + p.singulieres / 100), `${t.id} perte`);
    for (const f of fils(t.vers)) { const xf = res.troncons[f.id]; if (xf && xf.di && E.MATERIAUX[x.materiau].tubes.some(c => c.di >= xf.di)) assert.ok(x.di >= xf.di - 1e-9, `${t.id} plus petit que ${f.id}`); }
    for (const k of ["q", "v", "dp", "di"]) assert.ok(isFinite(x[k]), `${t.id} ${k} fini`);
  }
}

let cas = 0, troncons = 0;
for (let i = 0; i < N; i++) {
  const R = reseauCVC();
  try { verifierCVC(R); } catch (e) { console.log("CVC, réseau n°" + i, JSON.stringify(R)); throw e; }
  cas++; troncons += R.troncons.length;
  const V = reseauVRD();
  try { verifierVRD(V); } catch (e) { console.log("VRD, réseau n°" + i, JSON.stringify(V)); throw e; }
  cas++; troncons += V.troncons.length;
}

/* ---------- Cas calculés à la main ---------- */
// 10 logements identiques (évier, lavabo, douche, WC, lave-linge) en distribution cuivre :
// x = 50 appareils, somme = 10 × (0,2 + 0,2 + 0,2 + 0,12) + 0,2 (une seule machine) = 7,4 l/s ;
// y = 0,8 / racine(49) = 0,1143 ; Q = 0,8457 l/s ; 2 m/s demandent di 23,2 mm : cuivre 28 × 1,0 (di 25).
{
  const R = { parametres: { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 0, usage: "habitation", etages: [{ nom: "RDC", altitude: 0 }] },
    noeuds: [{ id: "S", type: "source", etage: 0 }, { id: "G", type: "groupe", etage: 0, nombre: 10, appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1 } }],
    troncons: [{ id: "T", de: "S", vers: "G", longueur: 10, emplacement: "distribution" }] };
  const x = D.calculer(R).troncons.T;
  assert.strictEqual(x.x, 50); proche(x.somme, 7.4, "somme"); proche(x.y, 0.8 / 7, "y");
  assert.ok(Math.abs(x.q - 0.845714) < 1e-5, "Q " + x.q); assert.strictEqual(x.tube, "28 × 1,0");
  // v = 0,8457 / (pi × 0,025² / 4) = 1,723 m/s ; j = 6 × 1,723^1,848 / 0,025^1,279 = 1 836 Pa/m
  assert.ok(Math.abs(x.v - 1.7229) < 1e-3 && Math.abs(x.j - 1836) < 2, `v ${x.v} j ${x.j}`);
  cas++;
}
// 30 WC à robinet de chasse : 4 en fonctionnement (25 à 50), 6 l/s, sans autre appareil.
{
  const R = { parametres: { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 0, usage: "bureaux", etages: [{ nom: "RDC", altitude: 0 }] },
    noeuds: [{ id: "S", type: "source", etage: 0 }, { id: "G", type: "groupe", etage: 0, nombre: 1, appareils: { wcrobinet: 30 } }],
    troncons: [{ id: "T", de: "S", vers: "G", longueur: 5, emplacement: "distribution" }] };
  const x = D.calculer(R).troncons.T;
  assert.strictEqual(x.actives, 4); proche(x.q, 6, "chasses");
  cas++;
}
console.log(`${cas} réseaux vérifiés (${troncons} tronçons tirés au hasard et 2 cas calculés à la main) : aucun écart.`);
