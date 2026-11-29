# Rendus réalistes des appareils sanitaires, par Blender sans interface (demande de Marius du
# 2026-11-29). Chaque appareil est modélisé avec des volumes simples, céramique blanche brillante,
# robinetterie chromée, inox, émail ; la caméra se cale toute seule sur l'appareil.
#   blender -b --disable-autoexec -P tests/rendu_appareils.py             (tous les appareils)
#   blender -b --disable-autoexec -P tests/rendu_appareils.py -- wc bidet (quelques-uns)
# Les urinoirs viennent de modèles 3D fournis par Marius, rangés dans docs/modeles/.
# Sortie : img/appareils/<id>.webp (fond transparent), lue par src/appareils_svg.js.
# Repère : x vers la droite, y vers le mur (le mur est le plan y = 0), z vers le haut, en mètres.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "img", "appareils")
os.makedirs(SORTIE, exist_ok=True)

# ---------------------------------------------------------------- matières
def matiere(nom, couleur, metal=0.0, rugo=0.4, coat=0.0, verre=False):
    m = bpy.data.materials.new(nom); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*couleur, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rugo
    if coat: b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.05
    if verre: b.inputs["Transmission Weight"].default_value = 1.0; b.inputs["IOR"].default_value = 1.45
    return m

def MAT():
    return {
        "ceramique": matiere("ceramique", (0.82, 0.82, 0.81), 0, 0.38, coat=0.08),
        "chrome": matiere("chrome", (0.85, 0.86, 0.87), 1, 0.16),
        "inox": matiere("inox", (0.78, 0.79, 0.80), 1, 0.28),
        "laiton": matiere("laiton", (0.88, 0.66, 0.30), 1, 0.25),
        "laiton_coule": matiere("laiton_coule", (0.80, 0.58, 0.24), 1, 0.5),
        "email": matiere("email", (0.80, 0.80, 0.79), 0, 0.45),
        "gris": matiere("gris", (0.35, 0.37, 0.39), 0, 0.45),
        "noir": matiere("noir", (0.04, 0.04, 0.045), 0, 0.35),
        "cloison": matiere("cloison", (0.55, 0.60, 0.62), 0, 0.5),
        "plastique": matiere("plastique", (0.84, 0.84, 0.83), 0, 0.45),
        "rouge": matiere("rouge", (0.7, 0.05, 0.04), 0, 0.35),
        "bleu": matiere("bleu", (0.05, 0.25, 0.75), 0, 0.35),
        "verre": matiere("verre", (0.85, 0.93, 0.95), 0, 0.02, verre=True),
        "hublot": matiere("hublot", (0.15, 0.2, 0.25), 0, 0.05, coat=1.0),
    }

# ---------------------------------------------------------------- formes
def lisser(o):
    for p in o.data.polygons: p.use_smooth = True

def biseau(o, l, seg=4):
    b = o.modifiers.new("biseau", "BEVEL"); b.width = l; b.segments = seg; b.limit_method = "ANGLE"; return o

def boite(sx, sy, sz, loc, mat, b=0.01, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if b: biseau(o, b)
    lisser(o); return o

def cyl(r, h, loc, mat, rot=(0, 0, 0), v=64, b=0.004, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=v, radius=r, depth=h, location=loc, rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot)
    o = bpy.context.object; o.data.materials.append(mat)
    if b: biseau(o, b)
    lisser(o); return o

def ovale(loc, ech, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1, location=loc)
    o = bpy.context.object; o.scale = ech; bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat); lisser(o); return o

def tore(R, r, loc, mat, rot=(0, 0, 0), ech=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=64, minor_segments=16)
    o = bpy.context.object
    if ech: o.scale = ech
    o.data.materials.append(mat); lisser(o); return o

def creuser(o, outil):
    """Retire le volume de l'outil (booléen), puis supprime l'outil."""
    m = o.modifiers.new("creux", "BOOLEAN"); m.operation = "DIFFERENCE"; m.object = outil
    # le biseau passe après le booléen pour adoucir l'arête du creux
    if "biseau" in o.modifiers: o.modifiers.move(o.modifiers.find("creux"), 0)
    bpy.context.view_layer.objects.active = o
    for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(outil, do_unlink=True)
    lisser(o); return o

def bac_ouvert(sx, sy, sz, loc, mat, b, ep=0.008):
    """Cuve ouverte en haut (évier) : boîte arrondie dont on retire le dessus, paroi mince."""
    o = boite(sx, sy, sz, loc, mat, b=b)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="biseau")
    bm = bmesh.new(); bm.from_mesh(o.data)
    haut = max(v.co.z for v in bm.verts)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.99 and f.calc_center_median().z > haut - 1e-4], context="FACES")
    bm.to_mesh(o.data); bm.free()
    so = o.modifiers.new("paroi", "SOLIDIFY"); so.thickness = ep; so.offset = -1
    lisser(o); return o

def tuyau(points, r, mat):
    """Canalisation ou bec qui suit une polyligne, en section ronde."""
    cu = bpy.data.curves.new("tuyau", "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(len(points) - 1)
    for i, p in enumerate(points): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new("tuyau", cu); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat); return o

def tuyau_lisse(points, rayons, mat):
    """Volume balayé le long d'une courbe lisse (NURBS) dont le rayon varie point par point :
    corps moulé d'un robinet, bec."""
    cu = bpy.data.curves.new("corps", "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = 1; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = 24
    sp = cu.splines.new("NURBS"); sp.points.add(len(points) - 1)
    for i, (q, r) in enumerate(zip(points, rayons)): sp.points[i].co = (*q, 1); sp.points[i].radius = r
    sp.order_u = 4; sp.use_endpoint_u = True
    o = bpy.data.objects.new("corps", cu); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat); return o

def arc(c, R, a0, a1, plan="yz", n=16):
    """Points d'un arc de centre c, rayon R, de a0 à a1 (degrés), dans le plan donné."""
    pts = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        u, v = R * math.cos(a), R * math.sin(a)
        pts.append((c[0], c[1] + u, c[2] + v) if plan == "yz" else (c[0] + u, c[1], c[2] + v))
    return pts

# ---------------------------------------------------------------- robinetterie
def mitigeur(x, y, z, M, h=0.15, bec=0.11):
    cyl(0.024, h, (x, y, z + h / 2), M["chrome"], b=0.006)
    cyl(0.013, bec, (x, y - bec / 2 - 0.01, z + h - 0.03), M["chrome"], rot=(math.pi / 2, 0, 0), b=0.003)
    cyl(0.008, 0.08, (x, y + 0.02, z + h + 0.03), M["chrome"], rot=(math.radians(-60), 0, 0), b=0.002)

def col_de_cygne(x, y, z, M):
    cyl(0.026, 0.06, (x, y, z + 0.03), M["chrome"])
    pts = [(x, y, z + 0.06), (x, y, z + 0.3)] + arc((x, y - 0.1, z + 0.3), 0.1, 0, 180)[1:] + [(x, y - 0.2, z + 0.22)]
    tuyau(pts, 0.013, M["chrome"])
    cyl(0.009, 0.09, (x + 0.04, y + 0.01, z + 0.12), M["chrome"], rot=(0, math.radians(70), 0), b=0.002)

def robinet_mural(x, z, M, bec=0.14, r=0.012, mat="chrome", volant=False):
    cyl(0.03, 0.012, (x, -0.006, z), M[mat], rot=(math.pi / 2, 0, 0))                # rosace
    cyl(r * 1.5, 0.07, (x, -0.04, z), M[mat], rot=(math.pi / 2, 0, 0))                # corps
    tuyau([(x, -0.07, z), (x, -0.07 - bec * 0.6, z), (x, -0.07 - bec * 0.8, z - 0.03), (x, -0.07 - bec * 0.85, z - 0.07)], r, M[mat])
    if volant:
        cyl(0.004, 0.05, (x, -0.04, z + 0.045), M[mat], b=0)
        tore(0.028, 0.006, (x, -0.04, z + 0.07), M["rouge"])
        for a in (0, 90): boite(0.056, 0.006, 0.006, (x, -0.04, z + 0.07), M["rouge"], b=0, rot=(0, 0, math.radians(a)))
    else:
        boite(0.012, 0.085, 0.012, (x, -0.07, z + 0.03), M[mat], b=0.003, rot=(math.radians(-25), 0, 0))

def robinet_puisage(M, x=0, Z=0.6, mat=None, douille=True):
    """Robinet de puisage d'après la coupe cotée envoyée par Marius (cotes en mm) : 107 mm de la
    face du mur au bout de la douille, axe de la tige à 57 mm du mur, entrée G 3/4 mâle sur 12,5 mm,
    corps en S (horizontal, renflé sous le chapeau, puis plongeant vers le nez), nez G 1 à écrou,
    douille cannelée légèrement inclinée, chapeau à écrou, presse-étoupe, béquille en T."""
    L, C = (M["laiton"], M["laiton_coule"]) if mat is None else (M[mat], M[mat])
    def P(u, v): return (x, -u / 1000, Z + v / 1000)          # u : distance au mur, v : hauteur sur l'axe
    def le_long(r, u0, u1, v, m, n=64, b=0.0006):              # cylindre d'axe horizontal (vers le mur)
        return cyl(r / 1000, (u1 - u0) / 1000, P((u0 + u1) / 2, v), m, rot=(math.pi / 2, 0, 0), v=n, b=b)
    def debout(r, v0, v1, u, m, n=64, b=0.0006):              # cylindre d'axe vertical
        return cyl(r / 1000, (v1 - v0) / 1000, P(u, (v0 + v1) / 2), m, v=n, b=b)
    # entrée filetée G 3/4 et six-pans
    le_long(12.6, 0, 12.5, 0, L)
    for i in range(6): tore(0.0128, 0.0009, P(1.5 + i * 1.8, 0), L, rot=(math.pi / 2, 0, 0))
    le_long(16.5, 12.5, 18, 0, C, n=6, b=0.0012)
    # corps moulé en S, d'un seul tenant, et dôme sous le chapeau
    tuyau_lisse([P(17, 0), P(26, -1.5), P(36, -2), P(46, 0), P(56, 4), P(66, 4), P(78, 1), P(88, -5), P(96, -12), P(100, -18)],
                [r / 1000 for r in (11.5, 12, 12.8, 12.2, 12.8, 12.8, 11.5, 11, 10.5, 10.5)], C)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1, location=P(57, 7))
    o = bpy.context.object; o.scale = (0.0135, 0.0165, 0.0165); o.data.materials.append(C); lisser(o)
    # chapeau, presse-étoupe, tige, béquille en T
    debout(12.5, 20, 27, 57, L, n=6, b=0.001)
    debout(9, 27, 35, 57, L)
    debout(8, 35, 41, 57, L, n=6, b=0.0008)
    debout(3.4, 41, 60, 57, L, b=0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0052, location=P(57, 62)); o = bpy.context.object; o.data.materials.append(L); lisser(o)
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.0032, radius2=0.0055, depth=0.021, location=(x, -0.057 - sx * 0.0125, Z + 0.062), rotation=(sx * math.pi / 2, 0, 0))   # béquille dans l'axe, comme sur la coupe
        o = bpy.context.object; o.data.materials.append(L); lisser(o); o.scale = (1, 0.75, 1)
    # nez G 1 à écrou et douille cannelée, sur l'axe incliné du bec
    ax = Vector((0.0, -0.18, -1.0)).normalized()               # en m : s'éloigne un peu du mur en descendant
    def sur_axe(d):                                            # point à d mm sous le bout du bec
        q = Vector(P(100.5, -19)) + ax * (d / 1000); return tuple(q)
    rot = Vector((0, 0, -1)).rotation_difference(ax).to_euler()
    cyl(0.0165, 0.012, sur_axe(6), L, rot=rot, v=6, b=0.0012)
    if douille:
        cyl(0.0092, 0.026, sur_axe(24), L, rot=rot, b=0.0005)
        for i in range(4):
            bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.0103, radius2=0.0088, depth=0.005, location=sur_axe(15 + i * 6), rotation=rot)
            o = bpy.context.object; o.data.materials.append(L); lisser(o)

# ---------------------------------------------------------------- appareils
def cuvette_wc(x, M, suspendu=False, reservoir=True):
    if suspendu:
        corps = boite(0.36, 0.52, 0.32, (x, -0.26, 0.26), M["ceramique"], b=0.08)
    else:
        corps = cyl(0.15, 0.4, (x, -0.33, 0.2), M["ceramique"], r2=0.19, b=0.02)
        corps.scale = (1, 1.45, 1); bpy.ops.object.transform_apply(scale=True)
        ovale((x, -0.33, 0.42), (0.19, 0.28, 0.06), M["ceramique"])
    creuser(corps, ovale((x, -0.33, 0.43), (0.15, 0.22, 0.2), M["ceramique"]))
    tore(0.17, 0.022, (x, -0.33, 0.45), M["plastique"], ech=(1, 1.3, 1))                   # abattant
    if reservoir:
        boite(0.38, 0.17, 0.4, (x, -0.09, 0.66), M["ceramique"], b=0.03)
        cyl(0.03, 0.01, (x, -0.09, 0.865), M["chrome"])

def coque_urinoir(x, z, l, p, h, M, k=0.35, avance=0.55, ep=0.022):
    """Urinoir en coque : ovale creux de largeur l, saillie p, hauteur h, coupé à plat contre le mur
    et ouvert sur l'avant par un plan incliné (le haut de l'ouverture recule vers le mur, la lèvre
    basse avance), ce qui donne un bord net."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1, location=(x, 0, z))
    o = bpy.context.object; o.scale = (l, p, h); bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(M["ceramique"])
    so = o.modifiers.new("coque", "SOLIDIFY"); so.thickness = ep; so.offset = -1
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="coque")
    def couper(p0, n):
        n = Vector(n).normalized()
        bpy.ops.mesh.primitive_cube_add(size=4, location=Vector(p0) + n * 2)
        c = bpy.context.object
        c.rotation_euler = Vector((0, -1, 0)).rotation_difference(n).to_euler()
        m = o.modifiers.new("coupe", "BOOLEAN"); m.operation = "DIFFERENCE"; m.object = c
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="coupe")
        bpy.data.objects.remove(c, do_unlink=True)
    couper((x, -0.002, z), (0, 1, 0))                    # dos, contre le mur
    couper((x, -p * avance, z), (0, -1, k))              # ouverture, plan incliné
    lisser(o); return o

def enveloppe(points, mat, biseau_l=0.0):
    """Volume convexe passant par les points donnés, arêtes adoucies si biseau_l."""
    me = bpy.data.meshes.new("enveloppe"); bm = bmesh.new()
    for q in points: bm.verts.new(q)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("enveloppe", me); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat)
    if biseau_l:
        biseau(o, biseau_l, seg=6)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="biseau")
    lisser(o); return o

def anneaux(niveaux):
    """Points de sections rectangulaires : (z, demi-largeur, distance au mur de la face avant, recul de la face arrière)."""
    pts = []
    for z, l, d, r in niveaux:
        for sx in (-1, 1):
            for y in (-r, -d): pts.append((sx * l, y, z))
    return pts

def urinoir_siphonique(M):
    """Urinoir à action siphonique d'après le plan coté envoyé par Marius : 355 mm de large, corps de
    620 mm (haut à 925 mm du sol), 385 mm de saillie, lèvre à 650 mm ; capot en haut, face avant
    inclinée ouverte, siphon intégré dans la céramique et alimentation Ø 35 cachée au dos."""
    corps = enveloppe(anneaux([(0.305, 0.105, 0.17, 0.0), (0.63, 0.1775, 0.385, 0.0), (0.925, 0.1775, 0.385, 0.0)]), M["ceramique"], 0.04)
    creux = enveloppe(anneaux([(0.44, 0.09, 0.2, 0.05), (0.64, 0.145, 0.34, 0.05), (0.875, 0.145, 0.36, 0.05)]), M["ceramique"], 0.035)
    creuser(corps, creux)
    # ouverture : tout ce qui est devant le plan incliné, au-dessus de la lèvre
    devant = enveloppe([(sx * 0.5, y, z) for sx in (-1, 1) for (y, z) in ((-0.29, 0.645), (-1.0, 0.645), (-0.3775, 1.0), (-1.0, 1.0))], M["ceramique"])
    creuser(corps, devant)

def cuvette_urinoir(x, M):
    """Cuvette d'urinoir d'après le plan coté envoyé par Marius : 290 mm de large, 400 mm de haut,
    315 mm de saillie, lèvre à 700 mm du sol (haut de la cuvette vers 1 015 mm) ; dos ovale fermé
    contre le mur ; siphon en bouteille dessous, sortie dans le mur à 530 mm."""
    coque_urinoir(x, 0.815, 0.145, 0.42, 0.2, M, k=0.32, avance=0.315 / 0.42)
    dos = cyl(1, 0.01, (x, -0.006, 0.815), M["ceramique"], rot=(math.pi / 2, 0, 0), v=96, b=0); dos.scale = (0.145, 0.2, 1)
    cyl(0.016, 0.06, (x, -0.08, 0.6), M["plastique"], b=0.002)                                   # tubulure
    cyl(0.026, 0.085, (x, -0.08, 0.53), M["plastique"], b=0.006)                                  # bouteille
    ovale((x, -0.08, 0.488), (0.026, 0.026, 0.012), M["plastique"])
    cyl(0.016, 0.08, (x, -0.04, 0.53), M["plastique"], rot=(math.pi / 2, 0, 0), b=0.002)          # sortie au mur

def urinoir(x, M):
    cuvette_urinoir(x, M)

MODELES = os.path.join(RACINE, "docs", "modeles")
def importer(fichier, noms, largeur, z_bas, M, matieres, lisse=False):
    """Importe des objets d'un modèle 3D fourni par Marius (fichier .blend, chargé sans exécuter de
    script), le ramène à sa largeur réelle, dos contre le mur (y = 0), bas à la hauteur z_bas, et
    remplace ses matières par celles des autres rendus pour garder le même aspect."""
    with bpy.data.libraries.load(os.path.join(MODELES, fichier), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in noms]
    objs = [o for o in dst.objects if o is not None]
    for o in objs: bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    x0, x1 = min(q.x for q in pts), max(q.x for q in pts)
    base = next(o for o in objs if o.name == noms[0])               # le premier objet donne le dos et le bas
    bp = [base.matrix_world @ Vector(c) for c in base.bound_box]
    k = largeur / (x1 - x0)
    T = Matrix.Translation(Vector((-(x0 + x1) / 2 * k, -max(q.y for q in bp) * k, z_bas - min(q.z for q in bp) * k))) @ Matrix.Scale(k, 4)
    for o in objs:
        o.matrix_world = T @ o.matrix_world
        if lisse and o.type == "MESH" and not any(m.type == "SUBSURF" for m in o.modifiers):
            sd = o.modifiers.new("lissage", "SUBSURF"); sd.levels = 2; sd.render_levels = 2
            lisser(o)
        for i, sl in enumerate(o.material_slots):
            if sl.material and sl.material.name.split(".")[0] in matieres: o.material_slots[i].material = M[matieres[sl.material.name.split(".")[0]]]
    return objs

def modele(id, M):
    if id == "evier":
        boite(1.0, 0.58, 0.82, (0, -0.31, 0.47), M["email"], b=0.004)                      # meuble
        boite(0.98, 0.56, 0.06, (0, -0.32, 0.03), M["gris"], b=0.002)                       # plinthe
        boite(0.002, 0.01, 0.7, (0, -0.605, 0.47), M["gris"], b=0)                          # joint des portes
        plan = boite(1.0, 0.6, 0.03, (0, -0.3, 0.895), M["inox"], b=0.004)
        creuser(plan, boite(0.42, 0.38, 0.2, (-0.22, -0.3, 0.9), M["inox"], b=0))
        bac_ouvert(0.42, 0.38, 0.18, (-0.22, -0.3, 0.82), M["inox"], 0.03)
        cyl(0.03, 0.004, (-0.22, -0.3, 0.732), M["chrome"])
        for i in range(6): boite(0.36, 0.008, 0.004, (0.26, -0.45 + i * 0.05, 0.912), M["inox"], b=0)
        col_de_cygne(-0.22, -0.07, 0.91, M)
    elif id == "lavevaisselle":
        boite(0.6, 0.6, 0.8, (0, -0.3, 0.48), M["email"], b=0.008)
        boite(0.58, 0.58, 0.08, (0, -0.32, 0.04), M["gris"], b=0.002)
        boite(0.6, 0.012, 0.1, (0, -0.606, 0.82), M["noir"], b=0.002)                       # bandeau
        cyl(0.008, 0.01, (0.18, -0.613, 0.82), M["bleu"], rot=(math.pi / 2, 0, 0), b=0)
        cyl(0.011, 0.4, (0, -0.63, 0.74), M["chrome"], rot=(0, math.pi / 2, 0))             # poignée
        boite(0.6, 0.002, 0.004, (0, -0.602, 0.765), M["gris"], b=0)
    elif id in ("lavabo", "lavemain"):
        k = 1 if id == "lavabo" else 0.66
        vasque = boite(0.6 * k, 0.46 * k, 0.16, (0, -0.23 * k, 0.8), M["ceramique"], b=0.05)
        creuser(vasque, ovale((0, -0.25 * k, 0.88), (0.24 * k, 0.17 * k, 0.13), M["ceramique"]))
        cyl(0.03, 0.16, (0, -0.2 * k, 0.66), M["chrome"]); tuyau([(0, -0.2 * k, 0.6), (0, -0.2 * k, 0.56), (0, 0, 0.56)], 0.016, M["chrome"])
        mitigeur(0, -0.06 * k, 0.88, M, h=0.14 * (0.85 if k < 1 else 1), bec=0.1 * k)
    elif id == "bidet":
        corps = cyl(0.17, 0.4, (0, -0.3, 0.2), M["ceramique"], r2=0.2, b=0.02)
        corps.scale = (1, 1.45, 1); bpy.ops.object.transform_apply(scale=True)
        haut = ovale((0, -0.3, 0.4), (0.2, 0.29, 0.06), M["ceramique"])
        creuser(haut, ovale((0, -0.32, 0.43), (0.15, 0.22, 0.12), M["ceramique"]))
        mitigeur(0, -0.09, 0.44, M, h=0.11, bec=0.09)
    elif id == "baignoire":
        bac_ouvert(1.7, 0.75, 0.56, (0, -0.375, 0.28), M["ceramique"], 0.06, ep=0.07)
        cyl(0.03, 0.01, (0.0, 0, 0.85), M["chrome"], rot=(math.pi / 2, 0, 0))
        boite(0.3, 0.05, 0.05, (-0.55, -0.03, 0.75), M["chrome"], b=0.015)                  # mitigeur mural
        tuyau([(-0.55, -0.05, 0.75), (-0.55, -0.16, 0.75), (-0.55, -0.18, 0.72)], 0.014, M["chrome"])
        cyl(0.018, 0.2, (-0.75, -0.06, 0.95), M["chrome"], rot=(math.radians(10), 0, 0))     # douchette
        cyl(0.03, 0.03, (-0.75, -0.075, 1.06), M["chrome"], rot=(math.radians(10), 0, 0))
    elif id == "douche":
        boite(0.9, 0.9, 0.05, (0, -0.45, 0.025), M["ceramique"], b=0.01)
        cyl(0.045, 0.004, (0, -0.45, 0.051), M["chrome"], b=0)
        boite(0.008, 0.88, 1.9, (0.445, -0.45, 1.0), M["verre"], b=0.002)
        boite(0.01, 0.01, 1.9, (0.445, -0.89, 1.0), M["chrome"], b=0)
        boite(0.32, 0.06, 0.06, (0, -0.04, 1.05), M["chrome"], b=0.02)                      # mitigeur thermostatique
        tuyau([(0.12, -0.04, 1.08), (0.12, -0.04, 2.0), (0.12, -0.3, 2.0)], 0.012, M["chrome"])   # colonne
        cyl(0.12, 0.012, (0.12, -0.3, 1.99), M["chrome"])                                    # pomme
        cyl(0.016, 0.18, (-0.1, -0.06, 1.25), M["chrome"], rot=(math.radians(8), 0, 0))       # douchette
    elif id == "wc":
        cuvette_wc(0, M)
    elif id == "wccollectif":
        # sanitaires collectifs : deux cuvettes suspendues, plaques de commande, cloison entre elles
        for x in (-0.48, 0.48):
            cuvette_wc(x, M, suspendu=True, reservoir=False)
            boite(0.24, 0.012, 0.16, (x, -0.006, 1.0), M["chrome"], b=0.004)
        boite(0.025, 0.75, 1.6, (0, -0.375, 0.95), M["cloison"], b=0.006)
        for yy in (-0.15, -0.65): cyl(0.015, 0.15, (0, yy, 0.075), M["chrome"])
    elif id == "wcrobinet":
        cuvette_wc(0, M, reservoir=False)
        tuyau([(0, -0.015, 1.05), (0, -0.015, 0.5), (0, -0.12, 0.47)], 0.014, M["chrome"])
        cyl(0.035, 0.11, (0, -0.05, 1.05), M["chrome"], rot=(math.pi / 2, 0, 0))            # robinet de chasse
        cyl(0.022, 0.02, (0, -0.11, 1.05), M["chrome"], rot=(math.pi / 2, 0, 0))
    elif id == "urinoir":
        # modèle 3D fourni par Marius ("urinoir classique") : céramique et tube de chasse
        importer("urinoir-classique.blend", ["Urinal Base", "Pipe"], 0.36, 0.4, M, {"Ceramic": "ceramique", "Metal": "chrome"})
    elif id == "urinoirsiph":
        # modèle 3D fourni par Marius ("urinoir à action siphonique") : coque extérieure et cuvette,
        # déjà en mètres ; maillage léger, lissé à la subdivision
        importer("urinoir-siphonique.blend", ["outer", "inner"], 0.29, 0.36, M, {"Urinal": "ceramique"}, lisse=True)
    elif id == "lavelinge":
        boite(0.6, 0.6, 0.85, (0, -0.3, 0.425), M["email"], b=0.01)
        boite(0.6, 0.012, 0.13, (0, -0.606, 0.77), M["email"], b=0.002)
        boite(0.16, 0.004, 0.06, (-0.1, -0.613, 0.77), M["noir"], b=0)
        cyl(0.03, 0.025, (0.18, -0.62, 0.77), M["chrome"], rot=(math.pi / 2, 0, 0))
        tore(0.17, 0.028, (0, -0.62, 0.42), M["chrome"], rot=(math.pi / 2, 0, 0))
        cyl(0.155, 0.02, (0, -0.612, 0.42), M["hublot"], rot=(math.pi / 2, 0, 0), b=0)
        boite(0.15, 0.004, 0.06, (-0.18, -0.603, 0.7), M["gris"], b=0)
    elif id == "bac":
        # d'après une photo de Marius : bac céramique suspendu, épais et profond, haut dosseret,
        # grille chromée posée en travers pour le seau, bonde, deux robinets muraux à croisillon
        bac_ouvert(0.52, 0.42, 0.34, (0, -0.21, 0.62), M["ceramique"], 0.05, ep=0.045)
        boite(0.52, 0.07, 0.26, (0, -0.035, 0.9), M["ceramique"], b=0.03)                    # dosseret
        cyl(0.04, 0.006, (-0.1, -0.2, 0.5), M["chrome"], b=0.002)                              # bonde
        for x in (-0.19, 0.19):
            cyl(0.008, 0.34, (x, -0.2, 0.795), M["chrome"], rot=(math.pi / 2, 0, 0), b=0)     # longerons de la grille
            for y in (-0.03, -0.37): cyl(0.011, 0.02, (x, y, 0.795), M["noir"], rot=(math.pi / 2, 0, 0), b=0.002)
        for i in range(5): cyl(0.006, 0.38, (0, -0.07 - i * 0.065, 0.795), M["chrome"], rot=(0, math.pi / 2, 0), b=0)
        for x in (-0.13, 0.13): robinet_puisage(M, x=x, Z=1.2, mat="chrome", douille=False)
    elif id in ("poste12", "poste34"):
        # ½ et ¾ ne diffèrent que par le filetage, invisible à cette échelle : même rendu (Marius)
        robinet_puisage(M)

# ---------------------------------------------------------------- scène, lumière, cadrage, rendu
def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.samples = 128; s.cycles.use_denoising = True; s.cycles.device = "CPU"
    s.render.resolution_x, s.render.resolution_y = 360, 300
    s.render.film_transparent = True
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"
    w = bpy.data.worlds.new("monde"); s.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.82, 0.86, 0.92, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.1
    return s

def eclairer_et_cadrer(s, id):
    objs = [o for o in s.objects if o.type in ("MESH", "CURVE", "FONT")]
    # boîte englobante : pour une courbe, ses points (sa boîte englobante brute est fausse)
    pts = []
    for o in objs:
        if o.type == "FONT": continue
        if o.type == "CURVE": pts += [o.matrix_world @ Vector(p.co[:3]) for sp in o.data.splines for p in sp.points]
        else: pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2; t = (hi - lo).length
    # ombres : sol et mur ne gardent que l'ombre portée
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0)); bpy.context.object.is_shadow_catcher = True
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0.001, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.is_shadow_catcher = True
    def lampe(nom, d, taille, puissance):
        l = bpy.data.lights.new(nom, "AREA"); l.size = taille * t; l.energy = puissance * t * t
        o = bpy.data.objects.new(nom, l); o.location = c + Vector(d) * t; s.collection.objects.link(o)
        tr = o.constraints.new("TRACK_TO"); tr.target = vise; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
    vise = bpy.data.objects.new("vise", None); vise.location = c; s.collection.objects.link(vise)
    lampe("principale", (-2.0, -0.7, 1.8), 0.45, 75)
    lampe("bouchage", (1.8, -1.4, 0.6), 1.0, 7)
    lampe("dessus", (0.2, -0.4, 2.6), 1.5, 9)
    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera")); s.collection.objects.link(cam); s.camera = cam
    cam.data.lens = 50
    VUES = {"poste12": (-1.0, -0.3, 0.32), "poste34": (-1.0, -0.3, 0.32)}       # robinet vu de profil, comme sur la coupe
    d = Vector(VUES.get(id, (-0.62, -1.0, 0.78))).normalized()
    fov = 2 * math.atan(cam.data.sensor_width / 2 / cam.data.lens) * min(1, 300 / 360)
    cam.location = c + d * (t / 2 / math.tan(fov / 2) * 1.08)
    tr = cam.constraints.new("TRACK_TO"); tr.target = vise; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"

IDS = ["evier", "lavevaisselle", "lavabo", "lavemain", "douche", "baignoire", "bidet", "wc", "wccollectif", "wcrobinet",
       "urinoir", "urinoirsiph", "lavelinge", "bac", "poste12", "poste34"]
choix = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else IDS
for id in choix:
    s = scene()
    modele(id, MAT())
    eclairer_et_cadrer(s, id)
    s.render.image_settings.file_format = "WEBP"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.quality = 86
    s.render.filepath = os.path.join(SORTIE, id + ".webp")
    bpy.ops.render.render(write_still=True)
    print("rendu", id)
