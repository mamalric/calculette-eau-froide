// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), description publiée (b27-outil.json) et serveur MCP
// (src/mcp_serveur.js) piloté comme le ferait un client : ancienne poignée de main initialize,
// puis MCP 2026-07-28 sans état.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const IA = require("../src/api_ia.js");
const D = require("../src/dtu6011.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

// Client MCP minimal : un message JSON par ligne, réponse retrouvée par son id.
function client() {
  const p = spawn(process.execPath, [path.join(__dirname, "..", "src", "mcp_serveur.js")], { stdio: ["pipe", "pipe", "pipe"] });
  let tampon = "", id = 0;
  const attente = {}, recus = [];
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", d => {
    tampon += d; let i;
    while ((i = tampon.indexOf("\n")) >= 0) {
      const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1); recus.push(m);
      if (attente[m.id]) { attente[m.id](m); delete attente[m.id]; }
    }
  });
  return {
    demander: (method, params) => new Promise(ok => { const k = ++id; attente[k] = ok; p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: k, method, ...(params ? { params } : {}) }) + "\n"); }),
    notifier: method => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n"),
    fermer: () => new Promise(ok => { p.on("exit", code => ok({ code, recus })); p.stdin.end(); })
  };
}
const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } };

(async () => {
  await test("exemple CVC : même résultat que l'exemple de la page", () => {
    const r = IA.calculerCVC(IA.exempleCVC()).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.debits_pointe.length, 1);
    proche(r.debits_pointe[0].q_ls, 0.968, 0.0005, "débit de pointe");
    assert.strictEqual(r.debits_pointe[0].appareils, 63);
    assert.strictEqual(r.troncons.find(t => t.id === "T2").emplacement, "colonne", "emplacement déduit des niveaux");
    assert.ok(r.point_critique && r.point_critique.chemin.length >= 3);
  });
  await test("réseau incomplet : erreurs lisibles, rien n'est inventé", () => {
    const r = IA.calculerCVC({ noeuds: [{ id: "C", type: "source" }, { id: "G", type: "groupe", appareils: { evier: 1, jacuzzi: 1 } }], troncons: [{ de: "C", vers: "X" }] }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.erreurs.some(e => /jacuzzi/.test(e) && /evier/.test(e)), "appareil inconnu, avec la liste des appareils");
    assert.ok(r.erreurs.some(e => /X introuvable/.test(e)));
    assert.ok(r.erreurs.some(e => /longueur/.test(e)));
    assert.ok(r.completions.some(c => /pMin = 3/.test(c)), "valeurs par défaut signalées");
  });
  await test("logement par défaut en habitation, pas pour un appareil seul", () => {
    const c = IA.completerCVC({ noeuds: [{ id: "C", type: "source" }, { id: "L", type: "groupe", appareils: { evier: 1 } }, { id: "W", type: "groupe", seul: true, appareils: { wc: 1 } }], troncons: [{ de: "C", vers: "L", longueur: 5 }, { de: "C", vers: "W", longueur: 5 }] });
    assert.deepStrictEqual(c.erreurs, []);
    assert.strictEqual(c.reseau.noeuds.find(x => x.id === "L").logement, true);
    assert.strictEqual(c.reseau.noeuds.find(x => x.id === "W").logement, false);
  });
  await test("pression insuffisante : non conforme, alerte citant le § 3.1", () => {
    const e = IA.exempleCVC(); e.parametres.pMin = 1.2;
    const r = IA.calculerCVC(e).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /§ 3\.1/.test(a.texte)));
    assert.ok(r.points.some(p => p.controles.some(c => /non respecté/.test(c))));
  });
  await test("chaîne CVC vers VRD : débits de pointe repris par bâtiment", () => {
    const cvc = IA.calculerCVC(IA.exempleCVC()).resume;
    const v = IA.exempleVRD();
    v.noeuds.find(x => x.id === "N2").debit = cvc.debits_pointe[0].q_ls;
    const r = IA.calculerVRD(v).resume;
    assert.strictEqual(r.points.find(p => p.id === "N2").debit_ls, 0.968);
    assert.ok(r.surpresseur && typeof r.surpresseur.hmt_mce === "number");
  });
  await test("exemple VRD : surpresseur au branchement", () => {
    const r = IA.calculerVRD(IA.exempleVRD()).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.surpresseur.necessaire, true);
    assert.strictEqual(r.surpresseur.batiment_dimensionnant, "Bât C");
    proche(r.debit_branchement_ls, 3.6, 1e-9);
  });
  await test("schémas : les exemples n'emploient que des valeurs admises", () => {
    const s = IA.schemaCVC(), apps = Object.keys(s.properties.noeuds.items.properties.appareils.properties);
    assert.deepStrictEqual(apps, D.APPAREILS.map(a => a.id));
    for (const x of IA.exempleCVC().noeuds) for (const k of Object.keys(x.appareils || {})) assert.ok(apps.includes(k), k);
    assert.ok(s.properties.parametres.properties.materiau.enum.includes(IA.exempleCVC().parametres.materiau));
    for (const o of IA.description().outils) assert.ok(/^eau_froide_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-eau-froide" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), ["eau_froide_catalogue", "eau_froide_cvc_exemple", "eau_froide_cvc_calculer", "eau_froide_vrd_exemple", "eau_froide_vrd_calculer"]);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "eau_froide_cvc_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "eau_froide_cvc_calculer", arguments: { reseau: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    proche(r.result.structuredContent.debits_pointe[0].q_ls, 0.968, 0.0005);
    const mauvais = await c.demander("tools/call", { name: "eau_froide_cvc_calculer", arguments: { reseau: { noeuds: [], troncons: [{ de: "A", vers: "B" }] } } });
    assert.strictEqual(mauvais.result.isError, true, "réseau invalide signalé à l'agent");
    const inconnu = await c.demander("tools/call", { name: "eau_chaude", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602);
    const methode = await c.demander("resources/list");
    assert.strictEqual(methode.error.code, -32601);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.strictEqual(d.result.resultType, "complete");
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-eau-froide");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, 5);
    const r = await c.demander("tools/call", { name: "eau_froide_vrd_calculer", arguments: { reseau: IA.exempleVRD() }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.strictEqual(r.result.structuredContent.surpresseur.necessaire, true);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    assert.deepStrictEqual(v.error.data, { supported: ["2026-07-28"], requested: "2099-01-01" });
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    // navigateur simulé : document.modelContext (brouillon W3C) et une page minimale
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let reseau = { parametres: {}, noeuds: [{ id: "C", type: "source", x: 0, y: -75 }], troncons: [] }, resultat = null;
    const page = { cle: "essai", versionTrace: 3, reseau: () => reseau, resultat: () => resultat, pret: () => !!resultat,
      installer: (r, disposer) => { reseau = r; if (disposer) r.noeuds.forEach((x, i) => { x.x = i * 180; x.y = -75; }); resultat = D.calculer(r); return 0; },
      affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage("cvc", page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), ["eau_froide_catalogue", "eau_froide_cvc_exemple", "eau_froide_cvc_calculer", "eau_froide_cvc_lire", "eau_froide_cvc_charger", "eau_froide_cvc_restaurer", "eau_froide_cvc_note"]);
      assert.strictEqual(B27.webmcp, 7);
      assert.ok(declares.every(o => typeof o.execute === "function" && o.inputSchema && typeof o.annotations.readOnlyHint === "boolean"));
      assert.strictEqual(declares.find(o => o.name === "eau_froide_cvc_charger").annotations.readOnlyHint, false);
      const ch = await declares.find(o => o.name === "eau_froide_cvc_charger").execute({ reseau: IA.exempleCVC() });
      assert.strictEqual(ch.ok, true); assert.strictEqual(ch.disposition, "automatique");
      proche(ch.resume.debits_pointe[0].q_ls, 0.968, 0.0005);
      assert.ok(JSON.parse(stock.essai_avant_ia).noeuds.length === 1, "réseau remplacé gardé");
      const re = await B27.appeler("eau_froide_cvc_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(reseau.noeuds.length, 1, "réseau d'avant remis");
      const lu = B27.lire();
      assert.strictEqual(lu.reseau.noeuds.length, 1);
      await assert.rejects(B27.appeler("eau_froide_vrd_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; }
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });
