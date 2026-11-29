// Tests du moteur CVC : node tests/test_dtu6011.js
const assert = require("assert");
const D = require("../src/dtu6011.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

test("simultanéité figure 4", () => {
  proche(D.simultaneite(10), 0.8 / 3, 1e-9);
  proche(D.simultaneite(65), 0.1, 1e-9);
  assert.strictEqual(D.simultaneite(1), 1);
  assert.strictEqual(D.simultaneite(2), 0.8);
});
test("robinets de chasse § 3.2.2", () => {
  assert.deepStrictEqual([3, 4, 12, 13, 24, 25, 50, 51].map(D.chassesSimultanees), [1, 2, 2, 3, 3, 4, 4, 5]);
});
test("figure 1", () => {
  assert.strictEqual(D.diametreFigure1(2), 11);
  assert.strictEqual(D.diametreFigure1(15), 20);
  proche(D.diametreFigure1(10), 18, 1e-9);
});
test("perte de charge § 3.2.1.3, cohérence des deux écritures", () => {
  // j (Pa/m, D en m) et J (mCE/m, D en mm) doivent donner la même valeur
  const v = 1.2, d = 20;
  const jPa = D.jEauFroide(v, d);
  const jmCE = 4.12 * Math.pow(v, 1.848) / Math.pow(d, 1.279);
  proche(jPa / 9810 / jmCE, 1, 0.03, "écart relatif"); // les deux écritures du DTU diffèrent de 2 % (arrondis)
});
test("débit général : une seule machine à laver, chasses à part", () => {
  const r = D.debitGeneral({ lavabo: 10, lavelinge: 5, wcrobinet: 4 });
  assert.strictEqual(r.x, 15);
  proche(r.somme, 10 * 0.2 + 0.2, 1e-9);
  assert.strictEqual(r.actives, 2);
  proche(r.q, (0.8 / Math.sqrt(14)) * 2.2 + 3.0, 1e-9);
});
test("méthode simplifiée cuivre", () => {
  assert.strictEqual(D.colonneSimplifiee("cuivre", 1, 1, 5).tube, "12 × 1,0");
  assert.strictEqual(D.colonneSimplifiee("cuivre", 4, 2, 5).tube, "14 × 1,0");
  assert.strictEqual(D.colonneSimplifiee("cuivre", 4, 2, 12).tube, "16 × 1,0"); // longueur > 9 m
  assert.strictEqual(D.colonneSimplifiee("cuivre", 30, 4, 3).tube, "28 × 1,0");
  assert.strictEqual(D.colonneSimplifiee("cuivre", 500, 4, 3), null);
});

function reseauType(methode) {
  return {
    parametres: { methode, materiau: "cuivre", pMin: 3, pStat: 4.5, singulieres: 10, usage: "habitation", continu: false,
      etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }] },
    noeuds: [
      { id: "S", nom: "Compteur", type: "source", etage: 0, hauteur: 0 },
      { id: "N1", nom: "Pied de colonne", type: "noeud", etage: 0, hauteur: 0 },
      { id: "L1", nom: "Logt R+1", type: "groupe", etage: 1, hauteur: 0, nombre: 2, logement: true,
        appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1 } },
      { id: "L2", nom: "Logt R+2", type: "groupe", etage: 2, hauteur: 0, nombre: 1, logement: true,
        appareils: { evier: 1, lavabo: 1, baignoire: 1, wc: 1, lavelinge: 1 } }
    ],
    troncons: [
      { id: "T1", de: "S", vers: "N1", longueur: 10, emplacement: "distribution" },
      { id: "T2", de: "N1", vers: "L1", longueur: 5, emplacement: "colonne" },
      { id: "T3", de: "N1", vers: "L2", longueur: 8, emplacement: "colonne" }
    ]
  };
}
test("réseau générale : débits, pressions, alertes", () => {
  const r = D.calculer(reseauType("generale"));
  assert.deepStrictEqual(r.erreurs, []);
  const t1 = r.troncons.T1;
  assert.strictEqual(t1.x, 15); // 3 logements x 5 appareils
  assert.ok(t1.di > 0 && t1.v <= 2.0);
  // T3 : un seul logement, somme des coefficients 2,5+1,5+3+0,5+1 = 8,5 -> figure 1
  const t3 = r.troncons.T3;
  assert.ok(t3.individuel);
  proche(t3.sommeCoef, 8.5, 1e-9);
  assert.ok(t3.di >= D.diametreFigure1(8.5));
  // pression : R+2 plus basse que R+1, statique 4,5 - 0,6 bar
  proche(r.noeuds.L2.pStat, 4.5 - 6 * 9810 / 1e5, 1e-9);
  assert.ok(r.noeuds.L2.p < r.noeuds.L1.p);
  assert.ok(r.alertes.some(a => /réducteur/.test(a.texte))); // 4,5 bar au RDC... au R+1 4,2 bar
  assert.ok(r.source.q > 0);
});
test("réseau défavorisé : somme des pertes = écart de pression", () => {
  const r = D.calculer(reseauType("generale"));
  const c = r.critique;
  assert.ok(c && c.etapes.length > 0);
  // le point le plus défavorisé est le groupe à la pression la plus basse
  for (const [id, x] of Object.entries(r.noeuds)) if (id === "L1" || id === "L2") assert.ok(c.p <= x.p + 1e-12);
  proche(c.pDepart - c.lin - c.sing - c.dz, c.p, 1e-9);
  proche(c.etapes[c.etapes.length - 1].p, c.p, 1e-12);
  assert.strictEqual(c.etapes[0].de, "S");
});
test("diamètres : jamais plus petits en amont qu'en aval", () => {
  // compteur, distribution, puis colonne (calculée à 1,5 m/s, donc plus grosse) : la distribution est portée au diamètre de la colonne
  const r = { parametres: { methode: "generale", materiau: "cuivre", pMin: 3, pStat: 4, singulieres: 10, usage: "habitation", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
    noeuds: [{ id: "S", type: "source", etage: 0 }, { id: "A", type: "noeud", etage: 0 }, { id: "B", type: "noeud", etage: 1 },
      { id: "G", type: "groupe", etage: 1, nombre: 9, logement: true, appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1, lavevaisselle: 1 } }],
    troncons: [{ id: "T1", de: "S", vers: "A", longueur: 10, emplacement: "distribution" }, { id: "T2", de: "A", vers: "B", longueur: 3, emplacement: "colonne" },
      { id: "T3", de: "B", vers: "G", longueur: 5, emplacement: "distribution" }] };
  for (const reseau of [r, reseauType("generale"), reseauType("simplifiee")]) {
    const res = D.calculer(reseau);
    for (const t of reseau.troncons) {
      const x = res.troncons[t.id]; if (!x || !x.di) continue;
      for (const f of reseau.troncons.filter(u => u.de === t.vers)) { const y = res.troncons[f.id]; if (y && y.di) assert.ok(x.di >= y.di, `${t.id} (${x.di}) < ${f.id} (${y.di})`); }
    }
  }
  const res = D.calculer(r);
  assert.ok(res.troncons.T1.remonte && res.troncons.T1.di === res.troncons.T2.di);
});
test("réseau simplifiée", () => {
  const r = D.calculer(reseauType("simplifiee"));
  assert.ok(r.troncons.T1.tube);
  assert.strictEqual(r.troncons.T1.luTotal, 3 * 0 + 2 * (2 + 1 + 2 + 1 + 2) + (2 + 1 + 4 + 1 + 2));
});
test("boucle et noeud isolé signalés", () => {
  const res = reseauType("generale");
  res.troncons.push({ id: "T4", de: "L1", vers: "L2", longueur: 1 });
  res.noeuds.push({ id: "X", nom: "Isolé", type: "noeud", etage: 0 });
  const r = D.calculer(res);
  assert.ok(r.erreurs.some(e => /deux fois/.test(e)));
  assert.ok(r.erreurs.some(e => /Isolé/.test(e)));
});
test("deux compteurs : arbres séparés, pressions propres à chacun", () => {
  const r = reseauType("generale");
  r.noeuds.push({ id: "S2", nom: "Compteur B", type: "source", etage: 0, hauteur: 0, pMin: 2, pStat: 3 },
    { id: "L3", nom: "Bureau", type: "groupe", etage: 0, hauteur: 0, nombre: 1, appareils: { lavabo: 1 } });
  r.troncons.push({ id: "T9", de: "S2", vers: "L3", longueur: 5, emplacement: "distribution" });
  const x = D.calculer(r);
  assert.strictEqual(x.erreurs.length, 0);
  assert.ok(x.sources.S && x.sources.S2);
  assert.strictEqual(x.sources.S2.x, 1);
  proche(x.sources.S2.q, D.APP.lavabo.q, 1e-9);
  assert.strictEqual(x.noeuds.S2.p, 2); assert.strictEqual(x.noeuds.S.p, 3);
  assert.strictEqual(x.source, x.sources.S);
});
test("3 m de hauteur piézométrique au point de puisage (§ 3.1, note 3)", () => {
  proche(D.P_PUISAGE_MIN, 0.2943, 1e-4);
  const r = reseauType("generale"); r.parametres.pMin = 1.2;
  const x = D.calculer(r);
  assert.ok(x.noeuds.L2.p < D.P_PUISAGE_MIN);
  assert.ok(x.alertes.some(a => a.cible === "L2" && /3 m/.test(a.texte)));
  r.parametres.pMin = 3;
  assert.ok(!D.calculer(r).alertes.some(a => /3 m/.test(a.texte)));
});
console.log(`${n} tests passés`);
