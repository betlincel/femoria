"""Öbür Yüz: açılışın tamamı tek sahnede, u∈[0,1] ilerlemesinin saf fonksiyonu olarak.
  python oburyuz.py <u | ilk:son:adet> <genişlik> <örnek> <çıktı öneki> [ince]
Kesme, geçiş efekti ya da görüntü büyütme yok: kamera ve geometri gerçekten hareket eder.
Dünya: tırnaklar sitedeki gibi dik (+Z), kamera -Y'den bakar. Parmak izi aynı eksende, kamerayla tırnakların arasında."""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nlib import *
EL, PEMBE, IZ_Y, EKSEN = 3.4, '#dd8ba2', -22.0, 1.7          # iz düzleminin y'si, kamera ekseninin yüksekliği
OZ = -.07 * 1.5; IZ_Z = EKSEN - OZ                             # girdabın ortası eksende
F32 = np.float32

# ---------- zaman ----------
def c2(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * t * (t * (6 * t - 15) + 10)      # ivmesi de sürekli
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
ZAMAN = [(0, 0), (5, .10), (24, .40), (39, .60), (46, .72), (69, .935), (71, .955)]                     # 72 kare → u: tırnak oluşumuna en çok kare
def zaman(k):
    """Tekdüze kübik (geri sarmaz, aşmaz). k: 0..1 kare ilerlemesi."""
    x, y = np.array(ZAMAN, float).T; x = x / x[-1]; h, d = np.diff(x), np.diff(y) / np.diff(x); m = np.zeros(len(x))
    for i in range(1, len(d)): a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    i = min(len(d) - 1, int(np.searchsorted(x, k, 'right') - 1)); t = (k - x[i]) / h[i]
    return float((2 * t ** 3 - 3 * t * t + 1) * y[i] + (t ** 3 - 2 * t * t + t) * h[i] * m[i] + (3 * t * t - 2 * t ** 3) * y[i + 1] + (t ** 3 - t * t) * h[i] * m[i + 1])
def egri(K, u):
    """İki ucu duran kübik eğri: K = [(u, değerler…)]"""
    x = np.array([k[0] for k in K], float); y = np.array([k[1:] for k in K], float); n = len(x); h = np.diff(x); A = np.zeros((n, n)); r = np.zeros_like(y)
    A[0, 0] = 2 * h[0]; A[0, 1] = h[0]; r[0] = 6 * (y[1] - y[0]) / h[0]; A[-1, -1] = 2 * h[-1]; A[-1, -2] = h[-1]; r[-1] = -6 * (y[-1] - y[-2]) / h[-1]
    for i in range(1, n - 1): A[i, i - 1:i + 2] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]; r[i] = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])
    m = np.linalg.solve(A, r); u = min(max(u, x[0]), x[-1]); i = min(n - 2, int(np.searchsorted(x, u, 'right') - 1)); a, b, H = x[i + 1] - u, u - x[i], h[i]
    return m[i] * a ** 3 / (6 * H) + m[i + 1] * b ** 3 / (6 * H) + (y[i] / H - m[i] * H / 6) * a + (y[i + 1] / H - m[i + 1] * H / 6) * b

# ---------- tek stüdyo: her sahnede aynı ----------
def studyo(u):
    """Sitedeki tırnakların stüdyosu + arkada siyah perde (krom kenarını beyazdan ayırır) + yanda geniş, yumuşak pembe ışık."""
    studio(); nt = bpy.context.scene.world.node_tree; n = nt.nodes; L = nt.links.new; bg = next(x for x in n if x.type == 'BACKGROUND' and x.inputs[0].is_linked); son = bg.inputs[0].links[0].from_socket
    tc = n.new('ShaderNodeTexCoord')
    def lob(yon, a0, a1, renk, guc, tur='MIX'):
        nonlocal son
        d = n.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = Vector(yon).normalized(); m = n.new('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHERSTEP'
        m.inputs['From Min'].default_value = math.cos(math.radians(a1)); m.inputs['From Max'].default_value = math.cos(math.radians(a0)); m.inputs['To Max'].default_value = guc
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = tur; x.inputs[7].default_value = (*renk, 1); L(tc.outputs['Generated'], d.inputs[0]); L(d.outputs['Value'], m.inputs[0]); L(m.outputs[0], x.inputs[0]); L(son, x.inputs[6]); son = x.outputs[2]
    lob((0, 1, 0), 24, 42, (.012, .012, .012), 1 - .62 * float(c2(.46, .56, u) - c2(.60, .70, u)))   # delikten geçerken kenardaki siyah halka incelir
    lob((.93, -.10, -.36), 2, 40, (1, .40, .55), .74 - .38 * float(c2(.58, .74, u)), 'MULTIPLY')     # çarpma: aydınlık yansıma pembeleşir, siyah siyah kalır
    L(son, bg.inputs[0])
def krom(ad='krom'):
    m = mat(ad, '#f2f2f4', .032, metal=1); nt = m.node_tree; p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 7; t.inputs['Detail'].default_value = 3
    r = nt.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = .022; r.inputs['To Max'].default_value = .048; c = nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(c.outputs['Object'], t.inputs['Vector']); nt.links.new(t.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], p.inputs['Roughness']); return m

# ---------- örtük yüzey → ağ ----------
def ag(phi, o, h):
    """Yüzey ağı (surface nets): işaret değiştiren hücre başına bir köşe."""
    s = phi < 0; k = np.zeros(tuple(d - 1 for d in s.shape), np.int8)
    B = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    kes = lambda d, A: A[d[0]:A.shape[0] - 1 + d[0], d[1]:A.shape[1] - 1 + d[1], d[2]:A.shape[2] - 1 + d[2]]
    for d in B: k += kes(d, s)
    I = np.argwhere((k > 0) & (k < 8)); no = np.full(k.shape, -1, np.int32); no[tuple(I.T)] = np.arange(len(I)); T = np.zeros((len(I), 3)); W = np.zeros(len(I))
    P = {d: phi[I[:, 0] + d[0], I[:, 1] + d[1], I[:, 2] + d[2]] for d in B}
    for d in B:
        for e in range(3):
            if d[e]: continue
            f = tuple(1 if j == e else d[j] for j in range(3)); a, b = P[d], P[f]; m = (a < 0) != (b < 0); t = np.where(m, a / np.where(m, a - b, 1), 0); q = np.zeros((len(I), 3)); q[:] = d; q[:, e] += t; T += q * m[:, None]; W += m
    V = (I + T / W[:, None]) * h + np.array(o); F = []
    for e in range(3):
        a, b = [j for j in range(3) if j != e]; sl = [slice(1, -1)] * 3; sl[e] = slice(0, -1); s0 = s[tuple(sl)]; sl[e] = slice(1, None); s1 = s[tuple(sl)]; J = np.argwhere(s0 != s1); ters = s0[tuple(J.T)]; J[:, [a, b]] += 1
        def c(da, db): K = J.copy(); K[:, a] -= da; K[:, b] -= db; return no[tuple(K.T)]
        q = np.stack([c(1, 1), c(0, 1), c(0, 0), c(1, 0)], 1); q = np.where((ters if e != 1 else ~ters)[:, None], q, q[:, ::-1]); F.append(q)
    F = np.concatenate(F); return V, F[(F >= 0).all(1)]
def oturt(V, f, tur=3, e=1e-3, en=.03):
    """Köşeleri formülün sıfırına çeker: ızgara basamağı kromda görünmez."""
    for _ in range(tur):
        p = f(V); g = np.stack([f(V + np.eye(3)[i] * e) - f(V - np.eye(3)[i] * e) for i in range(3)], 1) / (2 * e); a = np.clip(p / np.maximum((g * g).sum(1), 1e-4), -en, en); V = V - g * a[:, None]
    return V
def yon(V, f, e=3e-3):
    g = np.stack([f(V + np.eye(3)[i] * e) - f(V - np.eye(3)[i] * e) for i in range(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def nesne(ad, V, F, m, N=None):
    me = bpy.data.meshes.new(ad); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(F32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update(calc_edges=True); me.materials.append(m)
    if N is not None: me.normals_split_custom_set_from_vertices(N.astype(F32))                       # yansıma formülün yönünü izler, ağın basamağını değil
    o = bpy.data.objects.new(ad, me); bpy.context.collection.objects.link(o); return o

# ---------- 1. yüz: iz ----------
S = .098                                                       # metaball genişliği: tek çizgi tam daire kesit verir, komşular boyunla birleşir
def yer(r, a, k): 
    w = r * (1 + .018 * np.sin(2 * a + k) + .018 * np.sin(3 * a - k * .6) + .008 * np.sin(5 * a + k)); s, c = np.sin(a), np.cos(a)
    return (w * .74 * c * (1 - .16 * np.maximum(0, s) ** 1.5 * r)) * 1.5, (w * s - .07 * (1 - r)) * 1.5
#            r0    r1    açı0  açı1   kalınlık  uç0  uç1
CIZGI = [(.150, .800, .30, .30 + 6.283 * 2.05, .118, .55, .12),            # ana girdap: ortadan dışa kalınlaşır
         (.790, 1.32, .86, 2.75, .125, .20, .75), (.700, 1.22, 3.75, 5.62, .115, .22, .70),              # iki kol dışarı savrulur, uçta incelir
         (1.10, 1.26, -.75, .35, .070, .55, .60)]                                                       # kopmuş ince bir tel
DAMLA = [(1.40, 2.98, .062), (1.45, 3.17, .036), (1.31, 5.80, .056), (1.36, 5.98, .032), (1.30, .52, .040), (1.10, 3.35, .030)]
def iz_noktalari(u):
    P = []; kal = 1 + .20 * float(c2(.36, .56, u)); ac = float(c2(.40, .60, u))
    for n, (r0, r1, a0, a1, k, t0, t1) in enumerate(CIZGI):
        N = 40 + int(abs(a1 - a0) * (r0 + r1) * .75 * 150); t = np.linspace(0, 1, N); r = r0 + (r1 - r0) * t ** .92; a = a0 + (a1 - a0) * t
        if n == 0: r = r + ac * .10 * (1 - t) ** 1.5               # incelen film ortadan çekilir, delik açılır
        x, y = yer(r, a, n * 1.7 + (a if n == 0 else 0) * 0 + 1); ds = np.hypot(np.gradient(x), np.gradient(y))
        inc = lambda q, m: m + (1 - m) * np.minimum(1, q / .16) ** .6                                       # uçlar incelir: kablo değil, akan sıvı
        kk = k * inc(t, t0) * inc(1 - t, t1) * (1 + .16 * np.sin(t * (9 + n) + n * 2)) * (.80 + .20 * np.abs(np.sin(a)) ** 1.5) * (.62 + .38 * np.minimum(1, t * 1.3) if n == 0 else 1)
        kk = kk * kal; P.append(np.stack([x, y, np.exp(kk ** 2 / S ** 2) * ds / (math.sqrt(math.pi) * S)], 1))
    for r, a, k in DAMLA: x, y = yer(r, a, 3); P.append(np.array([[x, y, math.exp((k * kal) ** 2 / S ** 2)]]))
    return np.concatenate(P)
def iz_alan(u, h=.008):
    """H(x,y) = S²·ln(G). Yüzey: z² = H. Üst ve alt yarı tek formülden."""
    P = iz_noktalari(u); x0, y0, nx, ny = -1.5, -2.05, int(3.0 / h) + 1, int(4.0 / h) + 1; G = np.zeros((nx, ny)); R = int(S * 4.0 / h) + 1
    for x, y, w in P:
        i, j = int(round((x - x0) / h)), int(round((y - y0) / h)); a, b, c, d = max(0, i - R), min(nx, i + R + 1), max(0, j - R), min(ny, j + R + 1)
        if a >= b or c >= d: continue
        G[a:b, c:d] += w * np.outer(np.exp(-((x0 + np.arange(a, b) * h - x) / S) ** 2), np.exp(-((y0 + np.arange(c, d) * h - y) / S) ** 2))
    return S * S * np.log(np.maximum(G, 1e-9)), (x0, y0, h)
def ornek(A, g, x, y):
    fx, fy = np.clip((x - g[0]) / g[2], 0, A.shape[0] - 1.001), np.clip((y - g[1]) / g[2], 0, A.shape[1] - 1.001); i, j = fx.astype(int), fy.astype(int); a, b = fx - i, fy - j
    return A[i, j] * (1 - a) * (1 - b) + A[i + 1, j] * a * (1 - b) + A[i, j + 1] * (1 - a) * b + A[i + 1, j + 1] * a * b
def huni(u, x, y, z):
    """Düz izi aynı yüzey olarak huniye büker. Çizgiler sırt olarak kalır: Vadi'den Geçit'e geçiş budur."""
    D = 1.25 * float(c2(.38, .60, u)); R = .36 * float(c2(.42, .58, u)) + 2.6 * float(c2(.555, .67, u)); dx, dy = x, y - OZ; r = np.sqrt(dx * dx + dy * dy) + 1e-6; q = np.sqrt(r * r + R * R) / r; c = .42
    f = np.exp(-(r / c) ** 1.6); eg = D * f * 1.6 * (r / c) ** .6 / c; n = 1 / np.sqrt(1 + eg * eg)      # kalınlık yüzeye dik kalsın
    return dx * q - dx / r * eg * n * z, OZ + dy * q - dy / r * eg * n * z, z * n - D * f
def iz(u, m, ince):
    H, g = iz_alan(u, .008 if ince else .012); h = .0105 if ince else .014; Z = math.sqrt(max(H.max(), 1e-4)) + 2 * h; xs, ys, zs = np.arange(-1.45, 1.45, h), np.arange(-2.0, 1.9, h), np.arange(-Z, Z + h, h)
    H2 = ornek(H, g, *np.meshgrid(xs, ys, indexing='ij')); V, F = ag((zs[None, None] ** 2 - H2[..., None]).astype(F32), (xs[0], ys[0], zs[0]), h)
    f = lambda p: (p[:, 2] ** 2 - ornek(H, g, p[:, 0], p[:, 1])) / .16
    V = oturt(V, f, 3, .006, .01); bk = lambda P: np.stack([(q := huni(u, *P.T))[0], IZ_Y - q[2], IZ_Z + q[1]], 1); n = yon(V, f, .006)
    a = np.cross(n, np.where(np.abs(n[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]])); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(n, a); N = np.cross(bk(V + a * 1e-3) - bk(V - a * 1e-3), bk(V + b * 1e-3) - bk(V - b * 1e-3)); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    o = nesne('iz', bk(V), F, m, N); o.visible_glossy = False
    # duvar: gölge formülden gelir (gürültüsüz), kromun yansımasında beyaz yüzey kenara doğru söner
    sol = 1 - float(c2(.40, .53, u))
    if sol > .001:
        M = 1 / (1 + np.exp(-np.clip(H / .0011, -30, 30))); W = 9.0; n = 640; hh = W / n; X = np.linspace(-W / 2, W / 2, n); M2 = ornek(M, g, *np.meshgrid(X, X, indexing='ij')); ic = np.abs(X) < 1.45; M2 *= ic[:, None]; M2 *= (np.abs(X) < 1.95)[None]
        fr = np.fft.rfft2(M2); kx, ky = np.fft.fftfreq(n, hh)[:, None], np.fft.rfftfreq(n, hh)[None]; bl = lambda s, dx=0, dy=0: np.fft.irfft2(fr * np.exp(-2 * (math.pi * s) ** 2 * (kx * kx + ky * ky) - 2j * math.pi * (kx * dx + ky * dy)), s=(n, n))
        G = np.clip(.30 * bl(.035, 0, -.015) + .20 * bl(.11, .02, -.05) + .16 * bl(.34, .05, -.14), 0, 1) * sol
        im = bpy.data.images.new('golge', n, n, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.repeat(G.T[..., None], 4, 2).astype(F32).ravel())
        d = obj('duvar', [(-W / 2, IZ_Y + .045, IZ_Z - W / 2), (W / 2, IZ_Y + .045, IZ_Z - W / 2), (W / 2, IZ_Y + .045, IZ_Z + W / 2), (-W / 2, IZ_Y + .045, IZ_Z + W / 2)], [(0, 1, 2, 3)], golge_mat(im), False); uv = d.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); d.visible_glossy = d.visible_diffuse = d.visible_shadow = False
        b = obj('beyaz', [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], [(0, 1, 2, 3)], beyaz_mat(sol), False); b.location = (0, IZ_Y + .05, IZ_Z); b.visible_camera = b.visible_diffuse = b.visible_shadow = False
    return o
def golge_mat(im):
    m = bpy.data.materials.new('golge'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); t, e, tr, x, o = (n.new('ShaderNode' + k) for k in ('TexImage', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial')); t.image = im; t.interpolation = 'Cubic'; e.inputs[0].default_value = (.012, .012, .014, 1)
    L = nt.links.new; L(t.outputs[0], x.inputs[0]); L(tr.outputs[0], x.inputs[1]); L(e.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0]); return m
def beyaz_mat(k):
    """Kromun gördüğü duvar: yakında gri-beyaz, uzakta stüdyoya karışır. Tek düz beyaz porselen gibi duruyordu."""
    m = bpy.data.materials.new('beyaz'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); c, l, r, w, e, tr, x, o = (n.new('ShaderNode' + t) for t in ('TexCoord', 'VectorMath', 'MapRange', 'ValToRGB', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial')); l.operation = 'LENGTH'; L = nt.links.new
    r.interpolation_type = 'SMOOTHERSTEP'; r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = 5; r.inputs['To Min'].default_value = k; r.inputs['To Max'].default_value = 0
    R = w.color_ramp; R.elements[0].position = .02; R.elements[0].color = (.30, .30, .31, 1); R.elements[1].position = .30; R.elements[1].color = (.92, .92, .93, 1); v = n.new('ShaderNodeMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = .2
    L(c.outputs['Object'], l.inputs[0]); L(l.outputs['Value'], r.inputs[0]); L(l.outputs['Value'], v.inputs[0]); L(v.outputs[0], w.inputs[0]); L(w.outputs[0], e.inputs[0]); L(r.outputs[0], x.inputs[0]); L(tr.outputs[0], x.inputs[1]); L(e.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0]); return m

# ---------- öbür yüz: sıvıdan çıkan tırnaklar ----------
VAR = {-2: -.8, -1: 0, 0: .45, 1: -.4, 2: .9}; KN = Nail(); BIT = .955          # sahne burada durur
def duzen(i): b = .84 - i * i * .05; return [i * b * .42 * .76 * EL, .62 * abs(i), (.11 - i * i * .03 * b) * EL, EL * b / KN.L, 9.0 * i]
YER = {i: duzen(i) for i in range(-2, 3)}                       # x, y, z, ölçek, açı: hizala() sayfaya göre düzeltir
_y = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'oburyuz-yer.json')
if os.path.exists(_y):
    import json; YER = {int(k): v for k, v in json.load(open(_y)).items()}
def en(t):
    t = np.clip(t, 0, 1); k = KN.W * (.90 + .10 * np.sin(np.pi * np.minimum(1, t / .62))); k = k * np.sqrt(np.maximum(0, 1 - np.maximum(0, (.16 - t) / .16) ** 2.3)); return k * np.maximum(0, 1 - np.maximum(0, (t - .5) / .5) ** KN.tip) ** .62
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def tirnak_alani(p, i, asagi, kab=1, film=0):
    """nlib.Nail'in dolu hâli, uzaklığa yakın alan olarak."""
    X, Y, Z0, k, ac = YER[i]; a = math.radians(ac); x, y, z = p[..., 0] - X, p[..., 1] - Y, p[..., 2] - Z0; x, z = (x * math.cos(a) - z * math.sin(a)) / k, (x * math.sin(a) + z * math.cos(a)) / k + asagi; y = y / k
    N = KN; t = z / (N.L + .5 * film); tc = np.clip(t, .0005, .9995); w = en(tc) + film * np.sqrt(1 - tc ** 6); W = (N.W + film) * 1.12; q = np.minimum(np.abs(x) / W, .955); kv = np.sqrt(1 - q * q); u = np.clip(x / np.maximum(w, 1e-3), -1, 1); d = (1 - .7 * np.maximum(0, tc - .45) ** 2); eg = N.bend * np.sin(tc * 2.2) * .5
    v = VAR[i]; rel = kab * .030 * np.sin(7 * u + 9 * tc + v * 2 + 1.8 * np.sin(5 * tc + v)) * sm(0, .12, tc) * sm(1, .86, tc) * sm(1, .75, np.abs(u))
    on = (-N.arch * kv * d - eg - rel - film - y) / np.sqrt(1 + (N.arch * q / (W * kv)) ** 2)
    qe = np.minimum(w / W, .955); arka = y - (-N.arch * np.sqrt(1 - qe * qe) * d - eg + film + .09 + .10 * (1 - u * u) * np.minimum(1, w / .3))
    dw = (en(tc + .004) - en(tc - .004)) / (.008 * N.L); yan = np.abs(x) - w; yan = yan / np.sqrt(1 + np.minimum(dw * dw, 30) / (1 + (yan / .10) ** 2) ** 2); f = -smin(-on, -arka, .10); f = -smin(-f, -yan, .10)
    ust = z - N.L - .5 * film; f = np.where(ust > 0, np.hypot(np.maximum(f, 0), ust), f); return np.maximum(f, -z) * k        # ucun ötesi yuvarlak kapanır: film uçta kesilmez
def yuksel(u, i):
    """Orta önce; soldakiler sağdakilerden kıl payı önde. Çıkış yavaş başlar (yüzey gerilimi), sonda oturur."""
    a = .665 + .026 * abs(i) + (.009 if i > 0 else 0); return float(c2(a, a + .222, u)), a
def hat(x):
    """Sıvının oturduğu eğri: tırnak diplerinden geçer."""
    X = np.abs(x); y0, y2 = YER[0][1], (YER[2][1] + YER[-2][1]) / 2; xs = (YER[2][0] - YER[-2][0]) / 2; q = np.sqrt((X / xs) ** 2 + .03) - .17; return y0 - .12 + (y2 - y0) * q, YER[0][2] + (YER[2][2] - YER[0][2]) * np.minimum(X / xs, 1.6) ** 2
def sivi_alani(p, u, ro):
    """Damla → yayılan kütle → diplerde kalan son sıvı. ro: hacmi sabit tutan yarıçap."""
    ya = float(c2(.575, .715, u)); x = p[..., 0]; hy, hz = hat(x); s = u - .50; sal = .10 * math.exp(-s * 9) * math.cos(s * 75) if s > 0 else 0          # damla salınımı: ikinci kip, sönümlü
    X = ro * (1 + sal) * (1 - ya) + ya * (2.35 - .62 * float(c2(.79, .90, u))); ust = 2 + .5 * ya; X = max(X, 1e-3); pr = np.maximum(1e-6, 1 - np.abs(x / X) ** ust) ** .5; kap = 1 + ya * (.13 * math.exp(-max(0, u - .67) * 14) * (np.cos(np.sqrt(x * x + .09) * 3.4 - (u - .60) * 62) + .7 * np.sin(x * 2.3 + (u - .60) * 38)))  # yüzeyde ilerleyen kılcal dalga
    kab = 0
    for i in range(-2, 3): a = yuksel(u, i)[1]; kab = kab + .27 * float(c2(a - .045, a + .05, u) - c2(a + .07, a + .16, u)) * np.exp(-((x - YER[i][0]) / .35) ** 2)      # tırnak yüzeyi delmeden önce sıvı kabarır
    kap = kap + kab; n = float(c2(.80, .945, u)); boy = np.ones_like(x)
    if n > 0: g = sum(np.exp(-((x - YER[i][0] - .02 * i) / .30) ** 2) * (1 - .15 * abs(i)) for i in range(-2, 3)); boy = 1 - n + n * (1.25 * np.minimum(g, 1) - .22)          # kütle diplere çekilir, aralar boyun verip kopar
    r = ro * pr * kap * boy - .012; kav = float(c2(.67, .82, u)); hz = hz * (.30 + .70 * kav) + .70 * (1 - kav) * (YER[2][2] * .55 + YER[0][2] * .45); cy = (hy - .24 * (1 - n)) * ya - 5 * (1 - ya); cz = EKSEN * (1 - ya) + (hz + .14 - .10 * (1 - n)) * ya + kab * ro
    f = np.sqrt((p[..., 1] - cy) ** 2 + ((p[..., 2] - cz) * (1 + .10 * ya)) ** 2) - r; eg = np.minimum(np.abs(x) / X, 1) ** (ust - 1) * ro / X / np.sqrt(pr ** 2 + .02) * (ust / 2)
    return f / np.sqrt(1 + np.minimum(eg, 3) ** 2), cz
def oteki(p, u, ro, T=None):
    s, cz = sivi_alani(p, u, ro); f = None; us = 4 + 60 * np.maximum(sm(.08, .45, s), float(c2(.79, .93, u)) ** 2)      # birleşme yalnız sıvının yakınında
    for i in range(-2, 3):
        e, a = yuksel(u, i)
        if u <= a: continue
        L = KN.L; t = T[i] if T else tirnak_alani(p, i, (1 - e) * (L + .42), float(sm(.50, 1, e)), .11 * (1 - e))      # incelen film kabartmayı örter; desen sıvı süzülünce belirir
        kes = cz - .34 + 1.3 * (p[..., 0] - YER[i][0] + .16 * i * (1 - e)) ** 2 - 1.0 * float(sm(.66, 1, e)) - p[..., 2]; t = -smin(-t, -kes, .34 - .18 * e)                                       # sıvının altındaki kısım yok; üstünde incelen film
        k = .16 + .42 * (1 - float(sm(.45, 1, e))); q = smin(t, s, k) if ro > .012 else t; 
        if f is None: f = q; continue
        if ro <= .012: f = smin(f, q, .02); continue
        a, b = np.maximum(s - f, 0), np.maximum(s - q, 0); M = np.maximum(a, b) + 1e-9; f = s - M * (1 + (np.minimum(a, b) / M) ** us) ** (1 / us)      # iki kabarma dikişsiz birleşir
    return s if f is None else f
def izgara(h, u=1): xs, ys, zs = np.arange(-3.3, 3.3, h), np.arange(-6.1 if u < .72 else -1.35, 2.15, h), np.arange(-1.25, 3.75, h); return np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), -1).astype(F32), (xs[0], ys[0], zs[0])
_h = {}
def hacim(u):
    """Sıvının toplam hacmi beş tırnağın hacmine eşit ve sabit: ro her karede buna göre çözülür."""
    g = izgara(.065, u)[0]
    if 'V' not in _h: _h['V'] = float(np.clip(.5 - oteki(izgara(.065)[0], 1.0, 0) / .065, 0, 1).sum() * .065 ** 3)
    T = {i: tirnak_alani(g, i, (1 - yuksel(u, i)[0]) * (KN.L + .42), float(sm(.50, 1, yuksel(u, i)[0])), .11 * (1 - yuksel(u, i)[0])) for i in range(-2, 3) if u > yuksel(u, i)[1]}
    v = lambda r: float(np.clip(.5 - oteki(g, u, r, T) / .065, 0, 1).sum() * .065 ** 3)
    hedef = _h['V'] * (1 + .15 * float(c2(.76, .83, u) - c2(.87, .95, u))); a, b = 0.0, 1.5      # film sıvıyı gerer: en çok %15
    if u >= BIT or v(0.0) >= hedef: return 0.0, v(0.0)
    for _ in range(13): c = (a + b) / 2; a, b = (c, b) if v(c) < hedef else (a, c)
    return (a + b) / 2, v((a + b) / 2)
def oteki_yuz(u, m, ince):
    ro, V0 = hacim(min(u, BIT)); u = min(u, BIT); h = .0165 if ince else .030; g, o = izgara(h, u); nk = [d // 4 * 4 for d in g.shape[:3]]; g = g[:nk[0], :nk[1], :nk[2]]; kb = oteki(g[2::4, 2::4, 2::4], u, ro)      # önce kaba ızgara, sonra yalnız yüzeye yakın bloklar
    phi = np.repeat(np.repeat(np.repeat(kb, 4, 0), 4, 1), 4, 2).astype(F32); y = np.repeat(np.repeat(np.repeat(np.abs(kb) < 12 * h, 4, 0), 4, 1), 4, 2); phi[y] = oteki(g[y], u, ro); V, F = ag(phi, o, h); f = lambda p: oteki(p, u, ro); V = oturt(V, f, 4, 2e-3, h * .6); q = nesne('oteki', V, F, m, yon(V, f)); q.visible_glossy = False
    print(f'  sıvı ro={ro:.3f} hacim={V0:.3f}/{_h["V"]:.3f} köşe={len(V)}'); return q

# ---------- kamera ----------
SON_Y, SON_F = -16.0, 80.0
yb = lambda X, Y, Z: (X, IZ_Y - Z, IZ_Z + Y)                    # iz düzleminden dünyaya
def bak(a, b): d = np.array(b, float) - np.array(a, float); return tuple(d / np.linalg.norm(d))
_K = [(0, (1.05, -4.0, 5.6), (0, -.02, 0), 49, -.19), (.17, (.75, -3.25, 3.05), (.05, -.16, 0), 45, -.10), (.36, (.12, -1.62, .50), (0, -.10, .02), 34, 0), (.545, (0, -.17, 1.62), (0, OZ, 0), 36, 0), (.645, (0, OZ, -1.7), (0, OZ, -4), 74, 0), (.76, (0, OZ, -5.0), (0, OZ, -9), 79, 0), (BIT, (0, OZ, IZ_Y - SON_Y), (0, OZ, IZ_Y - SON_Y - 5), SON_F, 0)]
KAM = [(u, *yb(*p), *bak(yb(*p), yb(*t)), math.log(f), s) for u, p, t, f, s in _K]
def kamera(u, en_=None):
    k = egri(KAM, min(u, BIT)); b = Vector(k[3:6]).normalized(); sag = (Vector((1, 0, 0)) - b * b.x).normalized(); yuk = sag.cross(b); c = bpy.data.cameras.new('k'); c.lens = math.exp(k[6]); c.shift_x = k[7]; c.sensor_fit = 'HORIZONTAL'; c.clip_start = .02; c.clip_end = 200
    o = bpy.data.objects.new('k', c); M = Matrix((sag, yuk, -b)).transposed().to_4x4(); M.translation = Vector(k[:3]); o.matrix_world = M; bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o

def sahne(u, w, spp, ince=False):
    s = reset(w, w * 5 // 8, spp, True); s.cycles.adaptive_threshold = .02 if not ince else .012; s.cycles.max_bounces = 6; s.cycles.glossy_bounces = 4; s.cycles.blur_glossy = .15; s.render.image_settings.color_mode = 'RGBA'; s.render.filter_size = 1.3
    studyo(u); m = krom()
    if u < .68: iz(u, m, ince)
    if u > .42: oteki_yuz(u, m, ince)
    kamera(u); return s
def hizala(site):
    """Beş tırnağı sayfadaki tırnakların ölçülen yerine oturtur. site: el kutusunun yüksekliğine göre merkez ve boy."""
    import json; J = {k['i']: k for k in json.load(open(site))}; g = 36 / SON_F                      # 1 birim uzaklıkta kadraj eni
    U, T = np.meshgrid(np.linspace(-1, 1, 41), np.linspace(.0005, .9995, 161)); P = np.array([KN.p(u, t)[:] for u, t in zip(U.ravel(), T.ravel())])
    for i, k in J.items():
        a = math.radians(9 * i); hx, hz, hh = k['x'] * EL, k['y'] * EL, k['h'] * EL
        for _ in range(12):
            X, Y, Z, q, ac = YER[i]; x, y, z = P.T * q; wx, wz = x * math.cos(a) + z * math.sin(a) + X, -x * math.sin(a) + z * math.cos(a) + Z - EKSEN; m = -SON_Y / (y + Y - SON_Y); sx, sz = wx * m, wz * m
            ux, uz = sx * math.cos(a) - sz * math.sin(a), sx * math.sin(a) + sz * math.cos(a); cx, cz, h = (ux.max() + ux.min()) / 2, (uz.max() + uz.min()) / 2, uz.max() - uz.min(); mx, mz = cx * math.cos(a) + cz * math.sin(a), -cx * math.sin(a) + cz * math.cos(a)
            YER[i] = [X + hx - mx, Y, Z + hz - mz, q * hh / h, ac]
        print(i, 'kalan fark px (1280):', round((hx - mx) / 7.2 * 1280, 2), round((hz - mz) / 7.2 * 1280, 2), 'en oranı', round((ux.max() - ux.min()) / (k['w'] * EL), 3))
    json.dump({i: [round(float(c), 5) for c in v] for i, v in YER.items()}, open(_y, 'w'))
if __name__ == '__main__':
    if sys.argv[1] == 'hizala': hizala(sys.argv[2]); sys.exit()
    a, w, spp, on = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]; ince = 'ince' in sys.argv
    K = [(None, float(x)) for x in a.split(',')] if ':' not in a else [(f, zaman(f / (int(a.split(':')[2]) - 1))) for f in range(int(a.split(':')[0]), int(a.split(':')[1]))]
    for f, u in K:
        yol = os.path.abspath(f'{on}{f:03d}.png' if f is not None else f'{on}{u:.3f}.png')
        if f is not None and os.path.exists(yol): continue
        t = time.time(); s = sahne(u, w, spp, ince); t1 = time.time(); s.render.filepath = yol[:-4] + '.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(yol[:-4] + '.tmp.png', yol); print(f'KARE u={u:.3f} geometri {t1 - t:.1f} render {time.time() - t1:.1f} sn', flush=True)
