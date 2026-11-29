// Tests du moteur VRD : node tests/test_en805.js
const assert = require("assert");
const E = require("../src/en805.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

test("Colebrook : tuyau lisse et rugueux", () => {
  // Re = 1e5, tube lisse : lambda ~ 0,018 ; turbulent rugueux k/D = 0,01 : lambda ~ 0,038
  proche(E.lambda(1e5, 0, 0.1), 0.0180, 0.0005);
  proche(E.lambda(1e8, 0.001, 0.1), 0.0379, 0.0005);
});
test("perte de charge cohérente avec Darcy", () => {
  const h = E.perte(10, 100, 100, 0.4); // 10 l/s en di 100 mm, 100 m
  proche(h.v, 10e-3 / (Math.PI * 0.01 / 4), 1e-9);
  proche(h.dp, h.lambda * 100 / 0.1 * 500 * h.v * h.v, 1e-6);
});
test("fonte : diamètre intérieur estimé", () => {
  const dn100 = E.MATERIAUX.fonte.tubes.find(t => t.tube === "DN 100");
  proche(dn100.di, 118 - 2 * (3 + 4), 1e-9);
});
function site() {
  return {
    parametres: { materiau: "pe11", k: 0.4, singulieres: 0, vMax: 2, pMin: 2.0, pStat: 4, pCompteur: 0.3, pAppareils: 0.2, diBranchement: 0 },
    noeuds: [
      { id: "B", nom: "Branchement", type: "source", hauteur: 100 },
      { id: "N1", nom: "Té", type: "noeud", hauteur: 101 },
      { id: "A", nom: "Bât A", type: "groupe", hauteur: 102, debit: 1.2, pRequise: 3 },
      { id: "C", nom: "Bât C", type: "groupe", hauteur: 100, debit: 0.8, pRequise: 2.5 }
    ],
    troncons: [
      { id: "T1", de: "B", vers: "N1", longueur: 60 },
      { id: "T2", de: "N1", vers: "A", longueur: 40 },
      { id: "T3", de: "N1", vers: "C", longueur: 30 }
    ]
  };
}
test("site : débits cumulés, diamètres, surpresseur", () => {
  const r = E.calculer(site());
  assert.deepStrictEqual(r.erreurs, []);
  proche(r.troncons.T1.q, 2.0, 1e-9);
  assert.ok(r.troncons.T1.v <= 2);
  const s = r.surpresseur;
  assert.ok(s.necessaire);
  proche(s.q, 2.0, 1e-9);
  assert.strictEqual(s.pire, "Bât A");
  proche(r.noeuds.A.pAvecSurp, 3, 1e-9); // le plus défavorisé est juste servi
  assert.ok(r.noeuds.C.pAvecSurp >= 2.5);
  assert.ok(s.vArret > 0);
  if (s.directPossible) proche(s.pompes, Math.ceil(s.vArret / 0.15), 0);
  else assert.strictEqual(s.pompes, undefined);
});
test("réseau défavorisé : bâtiment à la plus faible marge, pertes cohérentes", () => {
  const r = E.calculer(site());
  const c = r.critique;
  assert.ok(c && c.etapes.length > 0);
  assert.strictEqual(r.surpresseur.pire, site().noeuds.find(n => n.id === c.noeud).nom);
  proche(c.pDepart, c.pBranchement - c.compteur - c.appareils, 1e-12);
  proche(c.pDepart - c.lin - c.sing - c.dz, c.p, 1e-9);
});
test("diamètres : jamais plus petits en amont qu'en aval", () => {
  const s = site(), res = E.calculer(s);
  for (const t of s.troncons) {
    const x = res.troncons[t.id]; if (!x || !x.di) continue;
    for (const f of s.troncons.filter(u => u.de === t.vers)) { const y = res.troncons[f.id]; if (y && y.di) assert.ok(x.di >= y.di, `${t.id} < ${f.id}`); }
  }
  // un tronçon imposé plus petit que l'aval est signalé, pas modifié
  const s2 = site(); const t0 = s2.troncons[0]; t0.diForce = E.MATERIAUX.pe11.tubes[0].di;
  const r2 = E.calculer(s2);
  assert.ok(r2.alertes.some(a => a.cible === t0.id && /plus petit/.test(a.texte)));
});
test("pas de surpresseur si la pression suffit", () => {
  const x = site(); x.parametres.pMin = 6;
  const r = E.calculer(x);
  assert.ok(!r.surpresseur.necessaire);
  assert.strictEqual(r.alertes.filter(a => a.niveau === "haute").length, 0);
});
test("débit imposé sur un tronçon", () => {
  const x = site(); x.troncons[0].debitForce = 1.5;
  proche(E.calculer(x).troncons.T1.q, 1.5, 1e-9);
});
test("raccordement direct possible : paliers de 0,15 m/s", () => {
  const x = site(); x.parametres.diBranchement = 120;
  const s = E.calculer(x).surpresseur;
  assert.ok(s.directPossible);
  assert.strictEqual(s.pompes, Math.ceil(E.vitesse(2.0, 120) / 0.15));
});
console.log(`${n} tests passés`);
