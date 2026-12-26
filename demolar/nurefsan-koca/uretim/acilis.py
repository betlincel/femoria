"""Açılış sahnesinin deneme kareleri. python acilis.py <kare> <ölçek> <örnek>
Kareler: iz, vadi, gecit, kollar, bes (Öbür Yüz) · serit, damla (Liquid Chrome alternatifleri)
Ölçek 1 = 1280×800. Çıktı: out/a_<kare>.png ve gölgesi hafifletilmiş .webp, saydam zemin."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nlib import *
PEMBE = '#dd8ba2'; V = Vector

def pembe_isik(g): return tuple(g * c for c in srgb('#d9708d')[:3])

# ---------- stüdyo: elle boyanan HDR ortam ----------
def ortam(paneller, taban=(.62, .95), n=1024, ufuk=0):
    """taban: (ufuk, tepe) parlaklığı. panel: (yön, yarı en, yarı boy, yumuşaklık, renk, eğim°, sönüm)"""
    h = n // 2; u = (np.arange(n) + .5) / n; v = (np.arange(h) + .5) / h
    ph, th = np.meshgrid(-(u - .5) * 2 * np.pi, (v - .5) * np.pi)
    D = np.stack([np.cos(ph) * np.cos(th), np.sin(ph) * np.cos(th), np.sin(th)], -1)
    E = np.repeat((taban[0] + (taban[1] - taban[0]) * np.abs(D[..., 2:3]) ** .7), 3, -1)
    if ufuk: E = E * (1 - .97 * np.exp(-((D[..., 2:3] - ufuk) / .045) ** 2))
    for yon, w, y, f, renk, egim, son in paneller:
        d = np.array(V(yon).normalized()); q = V(yon).to_track_quat('Z', 'Y').to_matrix(); a = math.radians(egim)
        X, Y = np.array(q.col[0]), np.array(q.col[1]); X, Y = X * math.cos(a) + Y * math.sin(a), Y * math.cos(a) - X * math.sin(a)
        z = D @ d; ok = z > .05; zz = np.where(ok, z, 1); px, py = D @ X / zz, D @ Y / zz
        s = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
        m = s((w - np.abs(px)) / f + .5) * s((y - np.abs(py)) / f + .5) * ok
        c = np.array(srgb(renk)[:3]) if isinstance(renk, str) else np.array([renk] * 3 if not isinstance(renk, tuple) else renk)
        E = E * (1 - m[..., None]) + c * (1 - son * np.clip(px / w * .5 + .5, 0, 1))[..., None] * m[..., None]
    im = bpy.data.images.new('ortam', n, h, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Linear Rec.709'
    im.pixels.foreach_set(np.concatenate([E, np.ones((h, n, 1))], -1).astype(np.float32).ravel())
    nt = bpy.context.scene.world.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeTexEnvironment'); t.image = im
    b, o = nt.nodes.new('ShaderNodeBackground'), nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(t.outputs[0], b.inputs[0]); nt.links.new(b.outputs[0], o.inputs[0])

def sivi_krom(ad='sivi', r=.028):
    """Ayna krom + gözle zor seçilen dalga ve pürüz farkı: kusursuz yüzey plastik görünür."""
    m = mat(ad, '#f1f1f3', r, metal=1); nt = m.node_tree; p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); L = nt.links.new
    tc = nt.nodes.new('ShaderNodeTexCoord'); a = nt.nodes.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 5; a.inputs['Detail'].default_value = 1
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .05; b.inputs['Distance'].default_value = .05
    c = nt.nodes.new('ShaderNodeTexNoise'); c.inputs['Scale'].default_value = 26; c.inputs['Detail'].default_value = 5
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .35; mr.inputs['From Max'].default_value = .75; mr.inputs['To Min'].default_value = r * .6; mr.inputs['To Max'].default_value = r * 2.4
    L(tc.outputs['Object'], a.inputs['Vector']); L(tc.outputs['Object'], c.inputs['Vector']); L(a.outputs[0], b.inputs['Height']); L(b.outputs[0], p.inputs['Normal']); L(c.outputs[0], mr.inputs[0]); L(mr.outputs[0], p.inputs['Roughness'])
    return m

def isik_zemin():
    """Kromun gördüğü zemin: yakında aydınlık beyaz, uzakta ortama karışır. Sert ufuk çizgisi plastik gibi durur."""
    m = bpy.data.materials.new('beyazz'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); L = nt.links.new
    tc, ln, mr, em, tr, mx, o = (n.new('ShaderNode' + t) for t in ('TexCoord', 'VectorMath', 'MapRange', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial'))
    ln.operation = 'LENGTH'; mr.interpolation_type = 'SMOOTHERSTEP'; mr.inputs['From Min'].default_value = .8; mr.inputs['From Max'].default_value = 7; em.inputs[0].default_value = (.93, .93, .94, 1); em.inputs[1].default_value = .92
    L(tc.outputs['Object'], ln.inputs[0]); L(ln.outputs['Value'], mr.inputs[0]); L(mr.outputs[0], mx.inputs[0]); L(em.outputs[0], mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); return m

def zemin(z=0):
    """Beyaz stüdyo zemini: kamerada yalnızca gölge, kromun yansımasında gerçek beyaz yüzey."""
    for ad, kam in (('golge', True), ('beyaz', False)):
        dz = 0 if kam else -.01; o = obj(ad, [(-30, -30, z + dz), (30, -30, z + dz), (30, 30, z + dz), (-30, 30, z + dz)], [(0, 1, 2, 3)], mat(ad, '#fbfbfb', .6) if kam else isik_zemin(), False)
        o.is_shadow_catcher = kam; o.visible_camera = kam
        if kam: o.visible_glossy = False; o.visible_diffuse = False
        else: o.visible_shadow = False

def kart(loc, hedef, w, h, renk, guc):
    """Yalnızca yansımada görünen ışıklı kart."""
    m = bpy.data.materials.new('kart'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); L = nt.links.new
    e, tr, mx, o, uv, sp = (n.new('ShaderNode' + t) for t in ('Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial', 'TexCoord', 'SeparateXYZ')); e.inputs[0].default_value = srgb(renk); e.inputs[1].default_value = guc
    L(uv.outputs['Object'], sp.inputs[0]); K = []
    for ek, yari in ((0, w / 2), (1, h / 2)):                       # kenara doğru söner: yansımada sert dikdörtgen kalmaz
        a, b = n.new('ShaderNodeMath'), n.new('ShaderNodeMapRange'); a.operation = 'ABSOLUTE'; b.interpolation_type = 'SMOOTHSTEP'; b.inputs['From Min'].default_value = yari * .35; b.inputs['From Max'].default_value = yari; b.inputs['To Min'].default_value = 1; b.inputs['To Max'].default_value = 0
        L(sp.outputs[ek], a.inputs[0]); L(a.outputs[0], b.inputs[0]); K.append(b)
    c = n.new('ShaderNodeMath'); c.operation = 'MULTIPLY'; L(K[0].outputs[0], c.inputs[0]); L(K[1].outputs[0], c.inputs[1]); L(c.outputs[0], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0])
    k = obj('kart', [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], m, False)
    k.location = loc; k.rotation_euler = (V(hedef) - V(loc)).to_track_quat('Z', 'Y').to_euler(); k.visible_camera = k.visible_diffuse = k.visible_shadow = False; return k

# ---------- sıvı: damlalar + isteğe bağlı ağlar → tek yüzey ----------
def sivi(P, m, voksel=.02, dolgu=5, ort=(2, 3), aglar=(), ad='sivi', yumusat=30):
    me = bpy.data.meshes.new(ad); me.vertices.add(len(P)); me.vertices.foreach_set('co', [c for p in P for c in p[:3]])
    me.attributes.new('yaricap', 'FLOAT', 'POINT').data.foreach_set('value', [p[3] for p in P])
    o = bpy.data.objects.new(ad, me); bpy.context.collection.objects.link(o)
    g = bpy.data.node_groups.new(ad, 'GeometryNodeTree'); N, L = g.nodes, g.links.new
    g.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    d = lambda t: N.new('GeometryNode' + t); gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
    mp, at, sd = d('MeshToPoints'), d('InputNamedAttribute'), d('PointsToSDFGrid'); at.data_type = 'FLOAT'; at.inputs['Name'].default_value = 'yaricap'
    L(gi.outputs[0], mp.inputs['Mesh']); L(at.outputs['Attribute'], sd.inputs['Radius']); L(mp.outputs[0], sd.inputs['Points']); sd.inputs['Voxel Size'].default_value = voksel; son = sd.outputs[0]
    for a in aglar:
        oi, ms, bo = d('ObjectInfo'), d('MeshToSDFGrid'), d('SDFGridBoolean'); oi.transform_space = 'RELATIVE'; oi.inputs['Object'].default_value = a; bo.operation = 'UNION'
        ms.inputs['Voxel Size'].default_value = voksel; L(oi.outputs['Geometry'], ms.inputs['Mesh'])
        girdi = [i for i in bo.inputs if i.enabled]; L(son, girdi[-1]); L(ms.outputs[0], girdi[-1]); son = bo.outputs[0]; a.hide_render = True
    fi, mn, gm, sh, sm = d('SDFGridFillet'), d('SDFGridMean'), d('GridToMesh'), d('SetShadeSmooth'), d('SetMaterial')
    fi.inputs['Iterations'].default_value = dolgu; mn.inputs['Width'].default_value, mn.inputs['Iterations'].default_value = ort; gm.inputs['Threshold'].default_value = 0; sm.inputs['Material'].default_value = m
    L(son, fi.inputs[0]); L(fi.outputs[0], mn.inputs[0]); L(mn.outputs[0], gm.inputs[0]); L(gm.outputs[0], sh.inputs[0]); L(sh.outputs[0], sm.inputs[0]); L(sm.outputs[0], go.inputs[0])
    o.modifiers.new('g', 'NODES').node_group = g
    # ağı dondur ve kalan voksel izini al: kromda her basamak görünür
    dg = bpy.context.evaluated_depsgraph_get(); q = bpy.data.objects.new(ad + '_ag', bpy.data.meshes.new_from_object(o.evaluated_get(dg))); bpy.context.collection.objects.link(q); bpy.data.objects.remove(o)
    k = q.modifiers.new('s', 'SMOOTH'); k.factor = .5; k.iterations = yumusat; print(ad, 'köşe', len(q.data.vertices)); return q

def zincir(L, r, adim=.02):
    """(x,y,z) noktalarından sık damla dizisi; r: sayı ya da f(0..1)"""
    P = []; B = [0]
    for a, b in zip(L, L[1:]): B.append(B[-1] + math.dist(a, b))
    j = 0
    for i in range(int(B[-1] / adim) + 1):
        s = min(B[-1], i * adim)
        while j < len(L) - 2 and B[j + 1] < s: j += 1
        t = (s - B[j]) / max(1e-9, B[j + 1] - B[j]); P.append(tuple(L[j][k] + (L[j + 1][k] - L[j][k]) * t for k in range(3)) + ((r(s / B[-1]) if callable(r) else r),))
    return P

# ---------- parmak izi, tırnak silüetinin içinde ----------
YUK = 1.5
def yer(r, a, k):
    """halka r (0..1), açı a → badem biçimli düzlem noktası. Uç +Y."""
    w = r * (1 + .014 * math.sin(2 * a + k) + .014 * math.sin(3 * a - k * .6) + .006 * math.sin(5 * a + k)); s, c = math.sin(a), math.cos(a)
    x = w * .66 * c * (1 - .16 * max(0, s) ** 1.5 * r); return (x * YUK + .015 * math.sin(k), (w * s - .07 * (1 - r)) * YUK)
def iz_damlalari(kalin=.074):
    """Beş kalın halka: parmak izini andırır, taranmış iz gibi görünmez."""
    P = []; rs = random.Random(7); T = 2 * math.pi; K = 5.35
    def cz(k, a0, a1, m=1):
        r = (k - .35) / (K - .35); n = 200; L = [(*yer(r, a0 + (a1 - a0) * i / n, k), 0) for i in range(n + 1)]; f0, f1 = rs.uniform(1.5, 3), rs.uniform(0, 6); u = math.dist(L[0], L[n // 2]) + math.dist(L[n // 2], L[n]) + .3
        def rr(t):
            y = abs(math.sin(a0 + (a1 - a0) * t))                       # tepede aralık geniş, çizgi de kalın
            return kalin * m * (.74 + .26 * r) * (1 + .42 * y ** 2 + .13 * math.sin(t * f0 * 6 + f1) + .34 * (math.exp(-(t * u / .10) ** 2) + math.exp(-((1 - t) * u / .10) ** 2)))
        P.extend(zincir(L, rr))
    cz(.95, .6, .6 + T - 1.1, 1.05); cz(2, 2.5, 2.5 + T - .62); cz(3, 1.15, 1.15 + T - .40); cz(4, -.85, 1.75); cz(4, 2.05, math.pi + 1.0); cz(4, math.pi + 1.32, T - 1.18, .95)
    cz(5.35, -1.05, 2.55, 1.05); cz(5.35, 2.82, math.pi + 1.25, 1.05)
    for k, a in ((3, 2.95), (4, .15), (4, 3.75)):              # sıvı köprüler
        q = lambda k: (k - .35) / (K - .35); k2 = k + 1 if k < 4 else 5.35
        P.extend(zincir([(*yer(q(k), a, k), 0), (*yer(q(k2), a + .04, k2), 0)], lambda t: kalin * (.62 + .55 * abs(2 * t - 1) ** 1.5)))
    return P

def kafes(P): return min(p[1] for p in P), max(p[1] for p in P)

# ---------- kareler ----------
def krom_oda(pembe=None, tepe=()):
    """Yere bakan planlar için: açık oda, iki siyah bayrak, uzun yumuşak ışık."""
    return [((.85, .35, .62), .20, 2.6, .34, .02, 24, 0), ((-.35, .3, 1), .20, 2.6, .22, 3.0, 22, .55), ((-1, -.35, .22), .30, 1.6, .40, .05, 10, 0)] + list(tepe) + ([pembe] if pembe else [])

def s_iz():
    ortam(krom_oda(tepe=[((.18, .05, 1), .06, 2.6, .16, .04, 22, 0), ((-.75, .2, .75), .08, 2.6, .18, .03, 20, 0)], pembe=((1, -.55, .32), .16, .45, .2, pembe_isik(1.0), 0, 0)))
    P = iz_damlalari(); sivi([(x, y, r * .95, r) for x, y, _, r in P], sivi_krom(), .012, 2)
    # birkaç serbest cıva damlası
    sivi([(x, y, r * .8, r) for x, y, r in ((.98, 1.12, .085), (1.13, .96, .038), (-1.12, -1.18, .06), (-1.26, -1.02, .028))], sivi_krom('d'), .008, 0, (1, 2), ad='damla')
    zemin(0); return cam((1.5, -6.2, 9.2), (0, -.06, 0), 80, shift=(-.21, 0))   # 34° eğik: tam tepeden bakış kabartmayı öldürüyor
def s_vadi():
    ortam(krom_oda(((1, .5, .22), .13, .20, .16, pembe_isik(.95), 0, 0), [((0, 1, .30), 2.2, .10, .10, .02, 0, 0), ((0, 1, .62), 1.6, .14, .12, 3.4, 0, 0)]))
    P = iz_damlalari(kalin=.059); sivi([(x, y, r * .72, r) for x, y, _, r in P], sivi_krom(), .010, 3)
    zemin(0); c = cam((.10, -1.72, .52), (.0, -.12, .02), 35); c.data.dof.use_dof = True; c.data.dof.focus_distance = 1.25; c.data.dof.aperture_fstop = 9; return c
def s_gecit():
    """Girdabın ortası: çizgiler sarmal sırtlara dönüşür, yüzey tek parça kalır. Delik beyaza açılır."""
    ortam([((.8, .5, .8), .26, 2.6, .4, .02, 28, 0), ((-.7, .5, .8), .22, 2.2, .34, 2.6, -24, .4), ((-.8, -.7, .7), .20, 1.6, .35, .03, 12, 0), ((.3, -1, .6), .9, .16, .2, 2.2, 0, 0)], (.55, .95))
    na, nv = 720, 620; v, f = [], []
    for j in range(nv + 1):
        q = j / nv; R = .50 * math.exp(q * 2.05)                       # delikten dışa üstel açılır
        for i in range(na):
            a = 2 * math.pi * i / na; d = 1 + .050 * math.sin(2 * a + .4 + q * 1.2) + .026 * math.sin(3 * a - q * 3) + .010 * math.sin(5 * a + q * 5)
            fz = q * 3.9 + a / (2 * math.pi) + .10 * math.sin(2 * a + 1) + .07 * math.sin(3 * a + q * 6)
            sirt = math.sin(math.pi * fz) ** 2 * .55 + abs(math.sin(math.pi * fz)) * .45                    # yuvarlak sırt, dar oluk
            son = ss(0, .07, q); g = R * .24 * (sirt - .5) * son
            rr = R * d + g * .35 * -1; z = -1.35 * math.exp(-q * 3.6) + g * 1.05 - .55 * (1 - son) ** 1.5
            v.append((rr * math.cos(a), rr * math.sin(a), z))
    for j in range(nv):
        for i in range(na): k = (i + 1) % na; f.append((j * na + i, j * na + k, (j + 1) * na + k, (j + 1) * na + i))
    o = obj('huni', v, f, sivi_krom()); k = o.modifiers.new('s', 'SMOOTH'); k.factor = .5; k.iterations = 10
    kart((.9, -.75, -.1), (-.3, .3, -1.0), .42, 1.5, PEMBE, 1.2)
    return cam((0, 0, 4.6), (0, 0, 0), 42)
def duzen():
    """Sitedeki .hand düzeni, birim = el kutusunun yüksekliği: (i, x, z, boy, açı)"""
    return [(i, i * .84 * (1 - 0) * .42 * .76 * (1 - i * i * .05 / .84), .11 - i * i * .03 * (.84 - i * i * .05), .84 - i * i * .05, 9 * i) for i in (-2, -1, 0, 1, 2)]
def dik_oda(): return [((-.60, -1, .15), .15, 2.0, .16, 2.8, 4, .45), ((.95, -.75, .1), .20, 2.0, .34, .02, -6, 0), ((-1, -.10, .1), .26, 1.8, .34, .02, 5, 0), ((.12, -1, -.05), .09, 1.7, .22, .05, 14, 0), ((.3, -.7, 1), .7, .22, .3, 2.0, 0, 0), ((.62, -1, -.40), .08, .34, .16, pembe_isik(1.2), 0, 0)]
EL = 3.4
def yerles(i, x, z, boy, aci, N):
    return Matrix.Translation((x * EL, .62 * abs(i), z * EL)) @ Matrix.Rotation(math.radians(aci), 4, 'Y') @ Matrix.Scale(EL * boy / Nail().L, 4)
VAR = {-2: -.8, -1: 0, 0: .45, 1: -.4, 2: .9}
def kapali(N, m, var, guc=1, nu=72, nt=200):
    """Arkası kapalı, dalgalı krom tırnak: SDF ile sıvıya kaynayabilir."""
    v, f = [], []
    rel = lambda u, t: guc * .030 * math.sin(7 * u + 9 * t + var * 2 + 1.8 * math.sin(5 * t + var)) * ss(0, .12, t) * ss(1, .86, t) * ss(1, .75, abs(u))
    for arka in (0, 1):
        for j in range(nt + 1):
            t = .0005 + .999 * j / nt; e = N.p(1, t)
            for i in range(nu + 1):
                u = 2 * i / nu - 1; p = N.p(u, t); p = Vector((p.x, e.y + .02 + .10 * (1 - u * u) * min(1, N.w(t) / .3), p.z)) if arka else p + N.n(u, t) * rel(u, t); v.append(p[:])
    K = nu + 1; A = K * (nt + 1)
    for j in range(nt):
        for i in range(nu):
            a = j * K + i; f.append((a, a + 1, a + K + 1, a + K)); b = A + a; f.append((b, b + K, b + K + 1, b + 1))
        for i, s in ((0, 1), (nu, -1)):
            a = j * K + i; f.append((a, a + K, A + a + K, A + a)[::s])
    for j, s in ((0, -1), (nt, 1)):
        for i in range(nu): a = j * K + i; f.append((a, a + 1, A + a + 1, A + a)[::s])
    return obj('kapali', v, f, m)
def oturt(o, kaliplar, ust=2, son=3):
    """Sıvı ağın tırnağa denk gelen köşelerini gerçek tırnak yüzeyine çeker: voksel basamağı kromda görünmesin."""
    from mathutils.bvhtree import BVHTree
    n = len(o.data.vertices); W = o.matrix_world; dg = bpy.context.evaluated_depsgraph_get(); q = bpy.data.objects.new('e', bpy.data.meshes.new_from_object(o.evaluated_get(dg)))
    co = np.empty(n * 3, np.float32); q.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    for a in kaliplar:
        M = np.array(a.matrix_world); I = np.linalg.inv(M); t = BVHTree.FromPolygons([(M[:3, :3] @ np.array(v.co) + M[:3, 3]).tolist() for v in a.data.vertices], [p.vertices[:] for p in a.data.polygons]); L = max(v.co.z for v in a.data.vertices)
        T = (co @ I[2, :3] + I[2, 3]) / L; aday = np.where((T > .12) & (T < 1.1))[0]
        for i in aday:
            p, _, _, d = t.find_nearest(co[i].tolist(), .07)
            if p is not None: w = ss(.14, .36, T[i]) * (1 - ss(ust, ust + .12, T[i])) * (1 - ss(.045, .07, d)); co[i] += (np.array(p) - co[i]) * w
    o.modifiers.clear(); o.data = q.data; o.data.vertices.foreach_set('co', co.ravel()); o.data.update(); k = o.modifiers.new('s', 'SMOOTH'); k.factor = .5; k.iterations = son
def el_studyo(alt=True):
    kart((0, 8, 1), (0, 0, 1), 17, 13, '#050505', .02)              # siyah perde: krom kenarını beyazdan ayırır
    studio(); kart((5.2, -3.6, 1.2), (0, 0, 1.5), .5, 5, PEMBE, 1.0); kart((-6, -1.2, 1), (0, 0, 1), 2.4, 16, '#0a0a0a', .05)
    if alt: kart((0, -5, -6.5), (0, 0, 0), 12, 1.1, '#0a0a0a', .05)
def s_bes():
    el_studyo(False)
    for i, x, z, b, a in duzen():
        N = Nail(); o = make('krom', VAR[i], N)[0]; o.matrix_world = yerles(i, x, z, b, a, N); o.data.materials[0] = sivi_krom(f'k{i}'); o.visible_glossy = False   # komşu yansıması göz gibi leke yapıyor; sitedeki tırnaklar da tek tek çekildi
    return cam((0, -22, EL * .5), (0, 0, EL * .5), 110)
def s_kollar():
    """Krom dalga beşe ayrılıp yükselir; ortadaki tırnak bitmiş, yanlar toplanıyor, dıştakiler henüz damla.
    Sap ya da boyun yok: sap + oval kaşık, kısa boyun mermi kovanı gibi okunuyor."""
    el_studyo(False); m = sivi_krom(); P, A = [], []; dol = {0: 1, -1: .97, 1: .86, -2: .70, 2: .56}
    dy = lambda x: min(1.7, .58 * math.sqrt(x * x + .12)) - .22; dz = lambda x: .10 + .13 * math.sin(x * 1.3 + .9) + .07 * math.sin(x * 2.9) + (.05 * (x + 2) ** 2 if x < -2 else -.02 * max(0, x - 2) ** 2)
    P += zincir([(-7 + 14 * t / 200, dy(-7 + 14 * t / 200), dz(-7 + 14 * t / 200)) for t in range(201)], lambda t: .50 + .07 * math.sin(t * 24) + .04 * math.sin(t * 47 + 1), .03)
    for i, x, z, b, a in duzen():
        N = Nail(); M = yerles(i, x, z, b, a, N); k = M.to_scale().x; f = dol[i]
        H = N if f == 1 else Nail(L=N.L * f, W=N.W * (1 if f > .7 else .96), arch=.50 + .16 * (1 - f), bend=.42 * f, tip=1.75 + 2.2 * (1 - f))
        o = kapali(H, m, VAR[i], .9 if f > .8 else .5); o.matrix_world = M; A.append(o)
    P += [(-2.9, .6, 1.05, .10), (-3.2, .6, 1.3, .045)]
    oturt(sivi(P, m, .016, 14, (2, 3), A, yumusat=40), A, son=10); return cam((0, -22, EL * .55), (0, 0, EL * .49), 98, shift=(-.13, 0))
def s_serit():
    """Kopuş: akan sıvı ip kendi yüzey gerilimiyle beş damlaya bölünür; damla uzadıkça tırnak olur."""
    el_studyo(); m = sivi_krom(); P, A = [], []
    y = lambda s: (-3.9 + 7.8 * s, 0, -1.25 + 2.9 * max(0, s) ** 1.5 + .13 * math.sin(s * 8))
    S = [y(i / 400 - .1) for i in range(441)]; U = [0]
    for a, b in zip(S, S[1:]): U.append(U[-1] + math.dist(a, b))
    def yay(u):
        j = min(range(len(U)), key=lambda j: abs(U[j] - u)); return Vector(S[j])
    u = U[40] + .42; uc = []
    for n, (boy, k, tip, bosluk) in enumerate(((.56, .46, 3.2, .36), (.92, .62, 2.8, .34), (1.36, .80, 2.35, .30), (1.88, .98, 2.0, .26), (2.45, 1.16, 1.75, 0))):
        a, b = yay(u), yay(u + boy); d = (b - a).normalized(); H = Nail(L=boy / k, W=.60 - .01 * n, arch=.60 - .02 * n, bend=.10 + .05 * n, tip=tip)
        M = Matrix.Translation(a) @ Matrix.Rotation(math.atan2(d.x, d.z), 4, 'Y') @ Matrix.Rotation((-1) ** n * .22, 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((0, .25, 0)); o = kapali(H, m, .3 * n - .5, .30 + .15 * n); o.matrix_world = M; A.append(o)
        uc.append((M @ (H.p(0, .06) + Vector((0, .22, 0))), M @ (H.p(0, .96) + Vector((0, .10, 0))), k)); u += boy + bosluk
    onc = Vector(S[0]); oy = .19
    for n, (t0, t1, k) in enumerate(uc):
        L = [tuple(onc.lerp(t0, t / 30) + Vector((0, 0, -.05 * math.sin(math.pi * t / 30)))) for t in range(31)]; ince = (.10, .070, .050, .034, .022)[n]
        P += zincir(L, lambda t, a=oy, b=.20 * k, c=ince: c + (a - c) * (1 - ss(0, .42, t)) + (b - c) * ss(.58, 1, t), .015); onc = t1; oy = .13 * k
    P += [(2.75, 0, -.30, .10), (2.98, 0, -.50, .045), (-1.2, 0, -1.65, .06)]
    oturt(sivi(P, m, .015, 7, (2, 2), A, yumusat=20), A, .80); return cam((.1, -22, .25), (.1, 0, .25), 84)
def s_damla():
    """Tek damla: beş tasarım kameranın arkasında durur, yalnızca kromun içinde görünür."""
    ortam([((-.75, -.35, .95), .22, 1.3, .22, 3.4, 20, .4), ((1, .05, .30), .30, 1.3, .35, .02, -8, 0), ((-1, .1, .15), .20, 1.2, .3, .02, 8, 0), ((0, .15, 1), .55, .4, .4, 2.4, 0, 0)], (.72, .95), ufuk=.03)
    m = sivi_krom(r=.016); bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=160, radius=1); o = bpy.context.object; o.data.materials.append(m)
    for v in o.data.vertices:                                     # yere oturan damla: altı yassı, omzu dolgun
        p = v.co.copy(); h = math.hypot(p.x, p.y); z = p.z; a = math.atan2(p.y, p.x); w = 1.34 * (1 + .035 * math.sin(2 * a + .6) + .018 * math.sin(3 * a))
        hh = max(h, 1e-6) ** (.70 if z < 0 else .97); v.co = (math.cos(a) * hh * w, math.sin(a) * hh * w * .92, (1.02 if z > 0 else .74) * z)
    for f in o.data.polygons: f.use_smooth = True
    k = o.modifiers.new('s', 'SMOOTH'); k.factor = .5; k.iterations = 20; o.location.z = .72
    sivi([(x, y, r * .74, r) for x, y, r in ((1.98, -.50, .19), (2.30, -.26, .08), (-1.92, -.70, .12), (1.72, -.98, .05))], m, .012, 0, (1, 2), ad='kucuk')
    for i, (st, v) in zip((2, 1, 0, -1, -2), (('french', 0), ('krom', 0), ('kabartma', 0), ('aura', 0), ('kedi', 1))):
        N = Nail(); e = group(f'g{i}', make(st, v, N), (i * 1.75, -5.2 + .25 * i * i, 0.35 - .12 * i * i), (0, -7 * i, 180), 2.05)
        e.scale = (2.05, 2.05, 2.9)
        for c in e.children: c.visible_camera = c.visible_shadow = c.visible_diffuse = False
    zemin(0); return cam((0, -13, 3.4), (0, 0, .82), 100)

def golge_hafiflet(yol):
    """Gölge yakalayıcı beyaz stüdyoda fazla koyu: yalnızca gölge piksellerinin saydamlığını yarıya indirir, .webp yazar."""
    from PIL import Image
    a = np.asarray(Image.open(yol).convert('RGBA')).astype(float) / 255; k = np.clip((.12 - a[..., :3].max(-1)) / .08, 0, 1); t = np.clip((a[..., 3] - .97) / .03, 0, 1); a[..., 3] *= 1 - k * .5 * (1 - t * t)
    Image.fromarray((a * 255 + .5).astype('uint8'), 'RGBA').save(yol[:-4] + '.webp', quality=92, method=5)

if __name__ == '__main__':
    ad, k, spp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); s = reset(int(1280 * k), int(800 * k), spp, True)
    s.cycles.adaptive_threshold = .012; s.cycles.max_bounces = 10; s.cycles.glossy_bounces = 6; s.render.use_persistent_data = True; s.cycles.blur_glossy = .2
    s.render.image_settings.color_mode = 'RGBA'; globals()['s_' + ad](); yol = os.path.abspath(f'out/a_{ad}{sys.argv[4] if len(sys.argv) > 4 else ""}.png'); render(yol); golge_hafiflet(yol)
