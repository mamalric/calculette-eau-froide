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
console.log(`${n} tests passés`);
