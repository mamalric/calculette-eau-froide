#!/usr/bin/env node
/* Calculettes Eau froide : serveur MCP local (transport stdio), sans dépendance.
   Il expose les outils de src/api_ia.js qui tournent partout (catalogue, exemples, calculs CVC
   et VRD) ; la note de calcul, elle, se produit dans la page (outil eau_froide_*_note en WebMCP
   ou window.B27.note()). La boucle du serveur (MCP 2026-07-28 et 2025-11-25) est la partie
   commune des outils B27 (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
const INSTRUCTIONS = `${IA.OUTIL.description} Commencer par eau_froide_catalogue et un exemple (eau_froide_cvc_exemple, eau_froide_vrd_exemple) pour le format ; eau_froide_cvc_calculer rend les débits de pointe par compteur à reporter en debit des bâtiments dans eau_froide_vrd_calculer. Chaque résumé dit s'il est conforme, cite le paragraphe du texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur. La note de calcul se produit dans la page ${IA.OUTIL.url} (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`;
require("./pilotage_ia.js").serveurMCP({ outil: IA.OUTIL, outils: IA.outils(), description: IA.description, etiquette: "eau-froide", instructions: INSTRUCTIONS });
