/* Pictogrammes des appareils sanitaires, au trait sur une grille de 24 (même manière que les icônes
   de la charte) : vues en plan pour les appareils posés au sol ou sur un plan, vue de face pour les
   urinoirs et le robinet de puisage. Global APPAREILS_SVG. */
(function (racine) {
  "use strict";
  const WC = '<rect x="6" y="2.5" width="12" height="5" rx="1"/><path d="M7.5 7.5c-1 3.5-.5 8.5 2 11a3.5 3.5 0 0 0 5 0c2.5-2.5 3-7.5 2-11"/><ellipse cx="12" cy="13" rx="2.6" ry="3.4"/>';
  const URINOIR = '<path d="M6 3h12v7a6 7 0 0 1-12 0z"/><path d="M9 3v6.5a3 3 0 0 0 6 0V3"/>';
  const ROBINET = '<path d="M3 9h8"/><path d="M11 7v4"/><path d="M11 9h5a3 3 0 0 1 3 3v2.5"/><path d="M8 5h6"/><path d="M11 5v2"/><path d="M19 17.5v.5"/>';
  const TRACES = {
    evier: '<rect x="2" y="7" width="20" height="11" rx="1.5"/><rect x="4" y="9" width="9" height="7" rx="1.5"/><path d="M15.5 10h4.5M15.5 12.5h4.5M15.5 15h4.5"/><circle cx="8.5" cy="12.5" r=".8"/><path d="M8.5 7V4h3"/>',
    lavabo: '<path d="M3 6h18v5a9 7.5 0 0 1-18 0z"/><ellipse cx="12" cy="11.5" rx="5.5" ry="4"/><circle cx="12" cy="12" r=".7"/><path d="M12 6v3"/>',
    lavemain: '<path d="M6 7h12v4a6 5.5 0 0 1-12 0z"/><ellipse cx="12" cy="11.5" rx="3.5" ry="2.6"/><path d="M12 7v2"/>',
    bidet: '<rect x="7" y="3" width="10" height="3" rx="1"/><path d="M7.5 6c-1.5 3-1.5 9 1.5 12.5a4.5 4.5 0 0 0 6 0c3-3.5 3-9.5 1.5-12.5"/><circle cx="12" cy="12" r="1.2"/>',
    baignoire: '<rect x="2" y="6" width="20" height="12" rx="2"/><rect x="4.5" y="8" width="15" height="8" rx="4"/><circle cx="7.5" cy="12" r=".8"/>',
    douche: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 4l16 16M20 4 4 20"/><circle cx="12" cy="12" r="1.6"/>',
    wc: WC,
    // WC collectif : la cuvette et deux personnes qui attendent, l'une derrière l'autre
    wccollectif: '<g transform="translate(-4.5 1) scale(.92)">' + WC + '</g><circle cx="20.6" cy="9.6" r="1.5"/><path d="M18.3 14.6a2.3 2.3 0 0 1 4.6 0"/><circle cx="16.6" cy="13.6" r="1.7"/><path d="M13.8 20.6a2.8 2.8 0 0 1 5.6 0"/>',
    wcrobinet: '<path d="M12 2v4.5"/><path d="M10 3.5h4"/><path d="M7.5 6.5c-1 3.5-.5 9 2 11.5a3.5 3.5 0 0 0 5 0c2.5-2.5 3-8 2-11.5z"/><ellipse cx="12" cy="12.5" rx="2.6" ry="3.4"/>',
    urinoir: URINOIR + '<path d="M12 17v4.5"/>',
    urinoirsiph: URINOIR + '<path d="M12 17v1.5a2 2 0 0 0 4 0v-.5a2 2 0 0 1 4 0V21"/>',
    lavelinge: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 7h16"/><circle cx="12" cy="14" r="4.5"/><circle cx="12" cy="14" r="2"/><circle cx="7" cy="4.8" r=".6"/><path d="M14 4.8h3"/>',
    lavevaisselle: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 7h16"/><path d="M8 4.8h8"/><path d="M7 18.5h10"/><path d="M8.5 18.5c0-3 .5-5.5 1.5-7.5M12 18.5V10.5M15.5 18.5c0-3-.5-5.5-1.5-7.5"/>',
    bac: '<rect x="3" y="5" width="18" height="14" rx="1"/><rect x="7" y="8.5" width="10" height="7"/><path d="M3 5l4 3.5M21 5l-4 3.5M3 19l4-3.5M21 19l-4-3.5"/><path d="M12 5V2.5h3"/>',
    poste12: ROBINET + '<text x="3" y="22" font-size="8" font-weight="700" stroke="none" fill="currentColor" font-family="Inter,Segoe UI,sans-serif">½</text>',
    poste34: ROBINET + '<text x="3" y="22" font-size="8" font-weight="700" stroke="none" fill="currentColor" font-family="Inter,Segoe UI,sans-serif">¾</text>'
  };
  function svg(id, taille) {
    const t = taille || 24;
    return `<svg class="ico-app" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACES[id] || TRACES.lavabo}</svg>`;
  }
  // Rangement de la bibliothèque, par pièce
  const FAMILLES = [
    ["Cuisine", ["evier", "lavevaisselle"]],
    ["Salle d'eau", ["lavabo", "lavemain", "douche", "baignoire", "bidet"]],
    ["WC et urinoirs", ["wc", "wccollectif", "wcrobinet", "urinoir", "urinoirsiph"]],
    ["Buanderie et entretien", ["lavelinge", "bac", "poste12", "poste34"]]
  ];
  /* Rendu réaliste de l'appareil, fait par Blender (tests/rendu_appareils.py), pour la bibliothèque ;
     le pictogramme au trait reste pour le synoptique et les listes, et en secours si l'image manque. */
  function rendu(id, l, h) {
    const k = TRACES[id] ? id : "lavabo";
    return `<img class="app-rendu" src="img/appareils/${k}.webp?v=6" width="${l}" height="${h}" alt="" onerror="this.outerHTML=APPAREILS_SVG.svg('${k}',40)">`;
  }
  racine.APPAREILS_SVG = { svg, rendu, FAMILLES, TRACES };
})(this);
