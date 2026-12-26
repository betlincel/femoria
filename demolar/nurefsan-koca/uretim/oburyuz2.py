"""Öbür Yüz V2: girdap → sıvı krom tünel → krom yüzey → tırnaklar → kaplama sıyrılır → sitenin kendi açılışı.
  python oburyuz2.py <saniye,… | ilk:son:adet> <genişlik> <örnek> <çıktı öneki> [ince]
V1 (oburyuz.py) değişmeden durur; iz çizgileri, tırnak kalıbı ve ağ araçları oradan gelir.
Zaman t hikâye saniyesidir; izlenen süreyi akis() verir. Her kare t'nin saf fonksiyonudur: sırasız ve paralel alınabilir."""
import oburyuz as V
from oburyuz import *
V.IZ_Y = IY = -33.0; TAU = 2 * math.pi                # iz geriye alındı: arada tünele yer var
SAG = np.array([1., 0, 0])
def nrm(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def G(x): return float(x)

# ---------- ışık: tek stüdyo; perde ve pembe zamanla yer değiştirir ----------
def lerpk(K, t): x = [k[0] for k in K]; return [G(np.interp(t, x, [k[i] for k in K])) for i in range(1, len(K[0]))]
def isik(t):
    perde, pem = lerpk([(0, 1, .74), (4.4, 1, .80), (5.0, 1, .60), (6.2, 1, .42), (7.3, .9, .3), (8.0, 0, 0)], t)
    # tünelde pembe ışık kameranın çevresinde döner; dışarıda V1'deki yerinde durur
    w = G(c2(2.4, 3.0, t) - c2(4.5, 5.2, t)); a = -.4 + 1.9 * (t - 2.6); d = (1 - w) * np.array([.93, -.10, -.36]) + w * np.array([.80 * math.cos(a), .62, .80 * math.sin(a)])
    return perde, pem, d, w
def studyo2(t):
    studio(); nt = bpy.context.scene.world.node_tree; n = nt.nodes; L = nt.links.new; bg = next(x for x in n if x.type == 'BACKGROUND' and x.inputs[0].is_linked); son = bg.inputs[0].links[0].from_socket; tc = n.new('ShaderNodeTexCoord'); perde, pem, d, w = isik(t)
    def lob(yon, a0, a1, renk, guc, tur='MIX'):
        nonlocal son
        if guc < .002: return
        v = n.new('ShaderNodeVectorMath'); v.operation = 'DOT_PRODUCT'; v.inputs[1].default_value = Vector(yon).normalized(); m = n.new('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHERSTEP'; m.inputs['From Min'].default_value = math.cos(math.radians(a1)); m.inputs['From Max'].default_value = math.cos(math.radians(a0)); m.inputs['To Max'].default_value = guc
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = tur; x.inputs[7].default_value = (*renk, 1); L(tc.outputs['Generated'], v.inputs[0]); L(v.outputs['Value'], m.inputs[0]); L(m.outputs[0], x.inputs[0]); L(son, x.inputs[6]); son = x.outputs[2]
    dz = G(c2(4.2, 4.8, t)); ort = (0, 1, .62 * dz)                 # yüzeyde perde yukarı kalkar: ufuk beyazda erir, dalgalar siyah çizgi keser
    lob(ort, 24 - 9 * dz, 42 - 10 * dz, (.012,) * 3, perde)
    for a, g in ((15, .95), (6.5, .95)): lob(ort, a - 3.4, a, (1.5,) * 3, g * w); lob(ort, a - 6, a - 3, (.012,) * 3, g * w)      # tünel: ileride iç içe ışık halkaları
    lob(d, 2, 40 - 12 * w, (1, .40, .55), pem, 'MULTIPLY'); L(son, bg.inputs[0])

def ornek(A, g, x, y):
    """İkinci derece B-spline: eğim sürekli kalır, kromda ızgara basamağı görünmez."""
    fx, fy = np.clip((x - g[0]) / g[2], 1, A.shape[0] - 2.001), np.clip((y - g[1]) / g[2], 1, A.shape[1] - 2.001); i, j = np.rint(fx).astype(int), np.rint(fy).astype(int); a, b = fx - i, fy - j; W = lambda q: (.5 * (.5 - q) ** 2, .75 - q * q, .5 * (.5 + q) ** 2); U, Z = W(a), W(b)
    return sum(A[i + m - 1, j + n - 1] * U[m] * Z[n] for m in range(3) for n in range(3))

# ---------- iz + film: çizgiler arası dolar, huni ve tünel aynı yüzeyin devamıdır ----------
def evre(t): return dict(v=G(np.interp(t, [0, .95, 1.75, 2.45, 2.9], [0, .17, .36, .50, .56])), D=1.25 * G(c2(1.65, 2.75, t)), R=.50 * G(c2(1.85, 2.75, t)), T=.35 * G(c2(1.75, 2.6, t)), re=-.5 + 3.4 * G(c2(1.7, 2.75, t)), sol=1 - G(c2(1.2, 1.75, t)))
TB, SEVIYE0, ACIK = .02, .55, 3.9                                  # ACIK: bu andan sonra tünelin ötesi gerçek yüzeydir, tırnaklar orada doğar
def dol(r, e): return 1.32 * sm(0, 1, (e['re'] - r) / .5)
def alan2(e, h): 
    P = iz_noktalari(e['v']); x0, y0, nx, ny = -1.9, -2.3, int(3.8 / h) + 1, int(4.5 / h) + 1; A = np.zeros((nx, ny)); R = int(S * 4.0 / h) + 1
    for x, y, w in P:
        i, j = int(round((x - x0) / h)), int(round((y - y0) / h)); a, b, c, d = max(0, i - R), min(nx, i + R + 1), max(0, j - R), min(ny, j + R + 1)
        if a < b and c < d: A[a:b, c:d] += w * np.outer(np.exp(-((x0 + np.arange(a, b) * h - x) / S) ** 2), np.exp(-((y0 + np.arange(c, d) * h - y) / S) ** 2))
    return A, (x0, y0, h)
def derin(r, e): return e['D'] * np.exp(-(r / .42) ** 1.6) + e['T'] * .5 * np.log1p((.3 / np.maximum(r, 1e-5)) ** 2)
def kaburga(th, d, t):
    """Tünel duvarındaki dalgalar: girdabın sarmalı devam eder, üstüne yavaş kılcal dalgalar biner."""
    a = 2 * th + 2.3 * d + .8 * np.sin(.7 * d + 1) - 1.3 * t; k = .5 + .5 * np.cos(a)
    return .045 + .085 * k ** 1.6 + .030 * np.sin(3 * th - 2.9 * d + 1 + 1.1 * t) + .017 * np.sin(4 * th + 6.1 * d + 1.2 * np.sin(1.3 * d) - 2.2 * t) + .009 * np.sin(7 * th - 9.5 * d + 2 * np.sin(2 * th + d) + 2.5 * t) + .024 * np.sin(2.4 * d + th - .8 * t)
def eksen(d):
    """Tünelin ekseni: iki yana kıvrılır, böylece çıkış son ana kadar görünmez."""
    e = np.clip((d - 1) / 9.5, 0, 1); return np.stack([1.45 * np.sin(np.pi * e) ** 2 * np.cos(np.pi * e * .55), IY + d, EKSEN + (SEVIYE0 + .5 - EKSEN) * c2(0, 1, e) - .55 * np.sin(np.pi * e) ** 2 * np.sin(np.pi * e * 1.0)], -1)
def cerceve(d): T = nrm(eksen(d + .02) - eksen(d - .02)); X = nrm(np.cross(T, [0, 0, 1.])); return T, X, np.cross(X, T)
def acil(d): return 1 - c2(8.8, 13.6, d), 1 + 9.5 * c2(9.2, 14.2, d) ** 2              # duvar açılır: 1 boru, 0 düzlem; en büyür
_D = np.array([(.8, .25, .8, .034), (-.35, .94, 1.35, .026), (.95, -.3, 2.2, .0145), (.1, 1, 2.9, .0095), (-.75, .66, 4.6, .0042), (.6, .8, 7.1, .0016)])
def dalga(x, y, t):
    """Yüzey dalgaları: küçük, yavaş, dağınık. Her tırnak çıkarken çevresine halka yollar."""
    h = sum(A * np.sin(k * (a * x + b * y) - math.sqrt(9 * k + .5 * k ** 3) * .45 * t + 1.7 * n) for n, (a, b, k, A) in enumerate(_D)) * (1 - .55 * G(c2(5.3, 6.6, t)))
    for i in range(-2, 3):
        g = t - cikis(i)[0] - .28
        if g <= 0: continue
        X, Y = YER[i][:2]; r = np.hypot(x - X, (y - Y)) + 1e-6; on_ = 2.6 * g; h = h + .055 * math.exp(-1.3 * g) * np.exp(-r * .35) * np.sin(7.5 * (r - on_)) * sm(0, .35, on_ + .2 - r) * sm(.12, .5, r)
    return h
def cikis(i): a = 3.55 + .13 * abs(i) + (.05 if i > 0 else 0); return a, a + 2.0
def seviye(t): return SEVIYE0 - .06 * G(c2(5.5, 6.6, t)) - 3.1 * G(c2(6.75, 8.05, t))

def izgara_ag(ad, P, m, W=None, ters=False, maske=None, alfa=None):
    """Satır × sütun ızgarayı, yönleri komşulardan hesaplanmış ağ yapar. W: içeri kabarma."""
    def yonler(Q):
        a = np.gradient(Q, axis=0); s = np.concatenate([Q[:, -2:-1], Q, Q[:, 1:2]], 1); b = (s[:, 2:] - s[:, :-2]) / 2; ac_ = np.linalg.norm(Q[:, 0] - Q[:, -1], axis=1) > 1e-4; b[ac_, 0] = (Q[:, 1] - Q[:, 0])[ac_]; b[ac_, -1] = (Q[:, -1] - Q[:, -2])[ac_]; n = nrm(np.cross(a, b)); return -n if ters else n
    if W is not None: P = P + yonler(P) * W[..., None]
    N = yonler(P); a, b = P.shape[:2]; i = (np.arange(a - 1)[:, None] * b + np.arange(b - 1)[None]).ravel(); F = np.stack([i, i + 1, i + b + 1, i + b], 1)
    if maske is not None: k = maske.ravel(); F = F[k[F].all(1)]
    o = nesne(ad, P.reshape(-1, 3), F, m, N.reshape(-1, 3))
    if alfa is not None: A = o.data.attributes.new('sol', 'FLOAT', 'POINT'); A.data.foreach_set('value', np.broadcast_to(alfa, P.shape[:2]).astype(F32).ravel())
    return o
def krom2(ad, sol=False, m=None):
    m = m or krom(ad)
    if sol:                                                    # ufukta beyaza karışır
        nt = m.node_tree; n = nt.nodes; o = next(x for x in n if x.type == 'OUTPUT_MATERIAL'); p = o.inputs[0].links[0].from_node; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'sol'; x = n.new('ShaderNodeMixShader'); t = n.new('ShaderNodeEmission'); t.inputs[1].default_value = 14; L = nt.links.new; u = n.new('ShaderNodeMath'); u.operation = 'SUBTRACT'; u.inputs[0].default_value = 1; v = n.new('ShaderNodeMath'); v.operation = 'POWER'; v.inputs[1].default_value = 3; w = n.new('ShaderNodeMath'); w.operation = 'SUBTRACT'; w.inputs[0].default_value = 1; L(a.outputs['Fac'], u.inputs[1]); L(u.outputs[0], v.inputs[0]); L(v.outputs[0], w.inputs[1]); L(w.outputs[0], x.inputs[0]); L(t.outputs[0], x.inputs[1]); L(p.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0])
    return m
def tunel(t, m, ince):
    e = evre(t); A, g = alan2(e, .008 if ince else .012); nt_ = 720 if ince else 420; th = np.linspace(-1.5 * math.pi, .5 * math.pi, nt_ + 1)      # dikiş tepede
    rc = max(TB, e['re'] - .5); kap = min(2.25, rc)                # bu yarıçapın içinde film kesintisiz
    if e['re'] > .55:
        rA = np.geomspace(kap, TB, 420 if ince else 260); dA = derin(rA, e); d0 = dA[-1]
        dB = d0 + np.cumsum(np.concatenate([np.full(int(12.6 / (.016 if ince else .028)), .016 if ince else .028), np.geomspace(.03, .7, 90)])); r = np.concatenate([rA, np.full(len(dB), TB)]); d = np.concatenate([dA, dB]); r2, d2, T2 = r[:, None], d[:, None], th[None]
        rr = np.sqrt(r2 ** 2 + e['R'] ** 2) * (1 + sm(.5, 2.5, d2) * (1 - sm(10.0, 12.8, d2)) * (.07 * np.sin(1.1 * d2 + 1) + .07 * np.sin(2 * T2 + .8 * d2))); C = eksen(d); Tn, X, Y = cerceve(d); psi, En = acil(d); psi, En = psi[:, None], En[:, None]
        ph = (T2 + math.pi / 2 + math.pi) % TAU - math.pi; ph = np.broadcast_to(ph, (len(d), nt_ + 1)).copy(); ph[:, 0], ph[:, -1] = -math.pi, math.pi     # altta 0, tepede ±π
        sx = rr * En * ph * (1 + 1.6 * (1 - psi) * (ph / math.pi) ** 2); kp = np.maximum(psi, 1e-4) / (rr * En); boru = psi > .9999; px = np.where(boru, rr * np.sin(ph), np.sin(kp * sx) / kp); py = np.where(boru, -rr * np.cos(ph), (1 - np.cos(kp * sx)) / kp - rr)
        # deliğe yakın: çizgilerin alanı; derinde: kaburgalar; dışarıda: yüzey dalgası
        gx, gy = r2 * np.cos(T2), OZ + r2 * np.sin(T2); H = S * S * np.log(np.maximum(ornek(A, g, gx, gy) + dol(r2, e), 1.0001)); q = sm(.07, .26, r2) * (1 - sm(.9, 2.2, d2)); W = np.sqrt(H) * q + kaburga(T2, d2, t) * (1 - q) * np.minimum(1, e['R'] / .3)
        P = C[:, None] + X[:, None] * px[..., None] + Y[:, None] * py[..., None]; k = sm(10.2, 13.6, d2); W = W * (1 - k) + dalga(P[..., 0], P[..., 1], t) * k
        # ağız: huni() ile aynı yüzey, d boyunca
        alfa = 1 - sm(4.5, 13, np.abs(P[..., 0])) * (d2 > 9); alfa = alfa * (1 - sm(3, 17, P[..., 1])); kes = None if t < ACIK else np.broadcast_to(d2 < 15.0, alfa.shape)
        o = izgara_ag('tunel', P, m, W, ters=True, maske=kes, alfa=alfa); o.visible_glossy = o.visible_shadow = o.visible_diffuse = False
    if t < 3.05:                                                    # henüz birleşmemiş çizgiler
        h = .0105 if ince else .014; ys, xs = np.arange(-2.0, 1.9, h), np.arange(-1.55, 1.45, h); X_, Y_ = np.meshgrid(xs, ys, indexing='ij'); H2 = S * S * np.log(np.maximum(ornek(A, g, X_, Y_) + dol(np.hypot(X_, Y_ - OZ), e), 1e-9)); Z = math.sqrt(max(H2.max(), 1e-4)) + 2 * h; zs = np.arange(-Z, Z + h, h); v, F = ag((zs[None, None] ** 2 - H2[..., None]).astype(F32), (xs[0], ys[0], zs[0]), h)
        Hf = lambda x, y: S * S * np.log(np.maximum(ornek(A, g, x, y) + dol(np.hypot(x, y - OZ), e), 1e-9)); f = lambda p: (p[:, 2] ** 2 - Hf(p[:, 0], p[:, 1])) / .16; v = V.oturt(v, f, 3, .006, .01); rv = np.hypot(v[:, 0], v[:, 1] - OZ)
        if e['re'] > .55: F = F[(rv[F] > kap - .03).all(1)]
        def bk(p):
            dx, dy = p[:, 0], p[:, 1] - OZ; r = np.hypot(dx, dy) + 1e-6; q = np.sqrt(r * r + e['R'] ** 2) / r; k = 1e-3; eg = -(derin(r + k, e) - derin(r - k, e)) / (2 * k) * r / np.sqrt(r * r + e['R'] ** 2); n = 1 / np.sqrt(1 + eg * eg); z = p[:, 2]
            return np.stack([dx * q - dx / r * eg * n * z, IY - (z * n - derin(r, e)), IZ_Z + OZ + dy * q - dy / r * eg * n * z], 1)
        n = yon(v, f, .006); a = nrm(np.cross(n, np.where(np.abs(n[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]]))); b = np.cross(n, a); N = nrm(np.cross(bk(v + a * 1e-3) - bk(v - a * 1e-3), bk(v + b * 1e-3) - bk(v - b * 1e-3))); o = nesne('iz', bk(v), F, m, N); o.visible_glossy = False
        if e['sol'] > .001: duvar(A, g, e['sol'])
def duvar(A, g, sol):
    H = S * S * np.log(np.maximum(A, 1e-9)); M = 1 / (1 + np.exp(-np.clip(H / .0011, -30, 30))); W = 9.0; n = 640; hh = W / n; X = np.linspace(-W / 2, W / 2, n); M2 = ornek(M, g, *np.meshgrid(X, X, indexing='ij')); M2 *= (np.abs(X) < 1.85)[:, None]; M2 *= (np.abs(X) < 2.2)[None]
    fr = np.fft.rfft2(M2); kx, ky = np.fft.fftfreq(n, hh)[:, None], np.fft.rfftfreq(n, hh)[None]; bl = lambda s, dx=0, dy=0: np.fft.irfft2(fr * np.exp(-2 * (math.pi * s) ** 2 * (kx * kx + ky * ky) - 2j * math.pi * (kx * dx + ky * dy)), s=(n, n)); Q = np.clip(.30 * bl(.035, 0, -.015) + .20 * bl(.11, .02, -.05) + .16 * bl(.34, .05, -.14), 0, 1) * sol
    im = bpy.data.images.new('golge', n, n, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.repeat(Q.T[..., None], 4, 2).astype(F32).ravel()); y = IY + .045
    d = obj('duvar', [(-W / 2, y, IZ_Z - W / 2), (W / 2, y, IZ_Z - W / 2), (W / 2, y, IZ_Z + W / 2), (-W / 2, y, IZ_Z + W / 2)], [(0, 1, 2, 3)], golge_mat(im), False); uv = d.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); d.visible_glossy = d.visible_diffuse = d.visible_shadow = False
    b = obj('beyaz', [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], [(0, 1, 2, 3)], beyaz_mat(sol), False); b.location = (0, IY + .05, IZ_Z); b.visible_camera = b.visible_diffuse = b.visible_shadow = False

# ---------- kamera: tek yol ----------
def _yb(X, Y, Z): return np.array([X, IY - Z, IZ_Z + Y])
def _tk(t, d, f, ileri=1.5): p = eksen(np.array(d)); return (t, *p, *nrm(eksen(np.array(d + ileri)) - p), math.log(f), 0)
def _ik(t, p, b, f, s): p, b = _yb(*p), _yb(*b); return (t, *p, *nrm(b - p), math.log(f), s)
SAYFA = (640.0, 344.56, 457.906)                                     # 1280×800 sayfada elin ortası ve boyu (px)
PB = SAYFA[2] / EL; SON_F2 = PB * 36 * -SON_Y / 1280; KAY_Y = (SAYFA[1] - 400) / 1280      # son kamera sayfayla birebir örtüşür
KAM2 = [_ik(0, (1.05, -4.0, 5.6), (0, -.02, 0), 49, -.19), _ik(.95, (.75, -3.25, 3.05), (.05, -.16, 0), 44, -.10), _ik(1.7, (.12, -1.62, .55), (0, -.10, .02), 34, 0), _ik(2.35, (0, -.20, 1.55), (0, OZ, 0), 32, 0), _tk(2.95, .3, 26), _tk(3.4, 2.5, 24), _tk(3.85, 5.0, 24), _tk(4.3, 7.6, 24), _tk(4.72, 10.2, 27, 2),
        (5.2, 0, -20.0, 1.20, 0, 1, 0, math.log(43), 0), (5.9, 0, -17.4, 1.50, 0, 1, 0, math.log(54), 0), (6.8, 0, SON_Y, EKSEN, 0, 1, 0, math.log(SON_F2), 0)]
def kamera2(t):
    k = egri(KAM2, min(t, KAM2[-1][0])); b = Vector(k[3:6]).normalized(); sag = (Vector((1, 0, 0)) - b * b.x).normalized(); yuk = sag.cross(b); c = bpy.data.cameras.new('k'); c.lens = math.exp(k[6]); c.shift_x = k[7]; c.shift_y = KAY_Y * G(c2(4.9, 6.7, t)); c.sensor_fit = 'HORIZONTAL'; c.clip_start = .01; c.clip_end = 300
    o = bpy.data.objects.new('k', c); M = Matrix((sag, yuk, -b)).transposed().to_4x4(); M.translation = Vector(k[:3]); o.matrix_world = M; bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o

# ---------- yüzeyden doğan tırnaklar, boyunlar, sıyrılan kaplama ----------
SIRA = [0, -1, 1, -2, 2]; TASARIM = {-2: 'french0', -1: 'krom0', 0: 'kabartma0', 1: 'aura0', 2: 'kedi0'}      # sitedeki el (Hero.tsx)
def yuksel2(t, i): a, b = cikis(i); return G(c2(a, b, t))
def cephe(t, i, x):
    """Kaplamanın geri çekilme çizgisi (tırnak boyu biriminde, uçtan dibe). Kenarı parmak parmak akar."""
    a = 6.62 + .10 * abs(i) + (.04 if i > 0 else 0); k = G(c2(a, a + 1.12, t)); kk = min(1, 6 * k) * min(1, 6 * (1 - k)); L = KN.L
    return (L + .35) * (1 - k) - .55 * k + kk * (.13 * np.sin(4.3 * x / KN.W + i * 2.1 + 2.2 * k) + .045 * np.sin(7.5 * x / KN.W + i + 1 - 3 * k) - .10 * (x / KN.W) ** 2), k
def taban(i): X, Y, Z0, k, ac = YER[i]; a = math.radians(ac); return X + .10 * k * math.sin(a), Y - .26 * k, Z0 + .10 * k * math.cos(a)      # sıvı boynun tırnağa tutunduğu yer
def boyun(p, t, i, zs):
    """Tırnak dibinden yüzeye inen sıvı sütunu: ortası incelir (yüzey gerilimi), kopar, iki uç geri toplanır, arada bir damla kalır."""
    bx, by, bz = taban(i); H = bz - zs; a = 7.02 + .055 * abs(i) + (.03 if i > 0 else 0); g = G(c2(a, a + .62, t)); x, y, z = p[..., 0], p[..., 1], p[..., 2]; zz = np.clip(z, zs - .2, bz)
    r = .13 * np.exp(-(bz - zz) / .22) * (1 - g) + .26 * np.exp(-(zz - zs) / .26) + .15 * (1 - g) ** 1.5 - .16 * g + .02 * np.sin(9 * zz + 20 * t) * (1 - g); r = r * np.sqrt(np.maximum(0, 1 - np.maximum(0, (z - bz) / .32) ** 2)); d = np.hypot((x - bx - .03 * np.sin(3 * (zz - bz))) / (1 + .7 * np.exp(-(bz - zz) / .25)), y - by); f = (d - r) / 1.25; f = np.maximum(f, z - bz - .32)
    m = G(sm(.42, .55, g) - sm(.85, 1, g)); 
    if m > 0: zm = bz - .42 * H - 2.2 * max(0, t - a - .33) ** 2 * 2; f = np.minimum(f, np.sqrt((x - bx) ** 2 + (y - by) ** 2 + ((z - zm) / (1 + .5 * (1 - m))) ** 2) - .075 * m)
    return f
def alan(p, t):
    zs = seviye(t); s = p[..., 2] - zs - dalga(p[..., 0], p[..., 1], t); f = s; kal = G(c2(6.3, 7.2, t)); U = None
    for i in range(-2, 3):
        e = yuksel2(t, i)
        if e <= 0: continue
        X, Y, Z0, k, ac = YER[i]; a = math.radians(ac); xl, zl = ((p[..., 0] - X) * math.cos(a) - (p[..., 2] - Z0) * math.sin(a)) / k, ((p[..., 0] - X) * math.sin(a) + (p[..., 2] - Z0) * math.cos(a)) / k; asagi = (1 - e) * (KN.L + .55)
        su = np.exp(-np.maximum(0, p[..., 2] - zs) / .55); film = .016 + (.10 * (1 - e) + .05 * (1 - kal)) * (.35 + .65 * su)      # film yukarıda ince, yüzeye yakın kalın: süzülüyor
        F, kk = cephe(t, i, xl)
        if kk >= 1: continue
        if kk > 0: film = film + .055 * np.exp(-((F - .13 - zl) / .11) ** 2) * min(1, 5 * kk)                                       # geri çekilen filmin kalın dudağı
        n = tirnak_alani(p, i, asagi, float(sm(.45, 1, e)), film)
        if kk > 0: n = -smin(-n, -(zl - F) * k, .13)
        b = min(.34, .13 + .30 * (1 - e)); U = n if U is None else np.minimum(U, n)
        q = smin(n, s, b); d1, d2 = np.maximum(s - f, 0), np.maximum(s - q, 0); M = np.maximum(d1, d2) + 1e-9; us = 4 + 60 * sm(.05, .30, s); f = s - M * (1 + (np.minimum(d1, d2) / M) ** us) ** (1 / us)
        if t > 6.5: f = smin(f, boyun(p, t, i, zs), .20)
    if 5.3 < t < KOP: f = smin(f, damla_alan(p, t, zs), .18)
    return f
def solma(X, Y, t):
    """Yüzeyin beyaza karışması: uçlarda hep, sonda izleyiciye doğru çekilerek."""
    kay = G(c2(6.95, 7.9, t)); return (1 - sm(4.5 - 1.5 * kay, 13 - 7 * kay, np.abs(X))) * (1 - sm(3 - 11 * kay, 17 - 19 * kay, Y))
def tirnaklar(t, m, ince):
    zs = seviye(t); h = .018 if ince else .030; alt = max(-2.3, zs - .30); xs, ys, zz = np.arange(-2.7, 2.7, h), np.arange(-1.35, 2.1, h), np.arange(alt, 3.72, h); g = np.stack(np.meshgrid(xs, ys, zz, indexing='ij'), -1).astype(F32); nk = [d // 4 * 4 for d in g.shape[:3]]; g = g[:nk[0], :nk[1], :nk[2]]
    kb = alan(g[2::4, 2::4, 2::4], t); R4 = lambda a: np.repeat(np.repeat(np.repeat(a, 4, 0), 4, 1), 4, 2); phi = R4(kb).astype(F32); y = R4(np.abs(kb) < 13 * h); phi[y] = alan(g[y], t); v, F = ag(phi, (xs[0], ys[0], zz[0]), h); f = lambda p: alan(p, t); v = V.oturt(v, f, 4, 2e-3, h * .6); al = np.maximum(solma(v[:, 0], v[:, 1], t), sm(zs + .10, zs + .42, v[:, 2])); F = F[(al[F] > .004).any(1)]; o = nesne('tirnaklar', v, F, m, yon(v, f)); A = o.data.attributes.new('sol', 'FLOAT', 'POINT'); A.data.foreach_set('value', al.astype(F32)); return o, (xs[0], xs[nk[0] - 1], ys[0], ys[nk[1] - 1])
def deniz(t, m, kutu, ince):
    """Uzaktaki yüzey: aynı dalga fonksiyonu, tırnakların çevresindeki kutu boş bırakılır."""
    ara = lambda a, b, n0, uz: np.concatenate([a - np.geomspace(.03, uz, 130)[::-1], np.linspace(a, b, n0), b + np.geomspace(.03, uz, 130)]); xs, ys = ara(kutu[0] + .05, kutu[1] - .05, 160, 12), ara(kutu[2] + .05, kutu[3] - .05, 110, 20); X, Y = np.meshgrid(xs, ys, indexing='ij'); P = np.stack([X, Y, seviye(t) + dalga(X, Y, t)], -1); ic = (X > kutu[0] + .06) & (X < kutu[1] - .06) & (Y > kutu[2] + .06) & (Y < kutu[3] - .06)
    al = solma(X, Y, t); mk = ~ic & (Y > IY + 13.75 if t < 4.95 else True) & (al > .004 if t > 6.95 else True)
    if not mk.any(): return
    o = izgara_ag('deniz', P, m, None, ters=True, maske=mk, alfa=al); o.visible_glossy = o.visible_shadow = o.visible_diffuse = False
def ters_ton(c):
    """Khronos PBR Neutral'ın tersi: karta basılan site görüntüsü ekrana aynı renkle çıkar."""
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); s, d = .76, .24; n = np.clip(c.max(-1, keepdims=True), 0, .997); pk = np.where(n > s, d * d / (1 - n) - d + s, n); g = 1 / (.15 * (pk - n) + 1); o = np.where(n > s, (c - n * (1 - g)) / g * pk / np.maximum(n, 1e-6), c); o = np.maximum(o, 0); m = o.min(-1, keepdims=True); x = np.where(m >= .04, m + .04, np.sqrt(np.maximum(m, 0) / 6.25)); return o + (x - m)
_kart = {}
def kart_goruntu(i):
    if i not in _kart:
        from PIL import Image, ImageFilter
        im = Image.open(f'../src/assets/t-{TASARIM[i]}.webp').convert('RGBA'); a = np.asarray(im).astype(float) / 255; _kart[i] = (a[..., :3], a[..., 3], im.width / im.height)
    return _kart[i]
def kartlar(t, site):
    """Kaplamanın altındaki tasarım: sitedeki görüntünün kendisi, sayfadaki yerinde. Karışma yok; kaplama çekildikçe görünür."""
    import json
    J = {k['i']: k for k in json.load(open(site))}; gol = golgeler(t, site); ornk = lambda A, x, y: A[np.clip(y, 0, 799).astype(int), np.clip(x, 0, 1279).astype(int)]
    for i in range(-2, 3):
        F0, kk = cephe(t, i, 0.)
        if kk <= 0: continue
        q = J[i]; a = math.radians(9 * i); H, W = q['h'] * EL, q['w'] * EL; rgb, al = kart_goruntu(i)[:2]; nh, nw = al.shape; vv = (np.arange(nh) + .5) / nh; uu = (np.arange(nw) + .5) / nw - .5; zl = KN.L * (1 - vv)[:, None]; xl = (uu * W / YER[i][3])[None]; F, _ = cephe(t, i, xl); uz = zl - F
        g = 1 - .42 * np.exp(-np.maximum(uz, 0) / .07) * (kk < 1); X_, Z_ = np.meshgrid(uu * W, (.5 - vv) * H); sxp, syp = SAYFA[0] + (q['x'] * EL + X_ * math.cos(a) + Z_ * math.sin(a)) * PB, SAYFA[1] - (q['y'] * EL - X_ * math.sin(a) + Z_ * math.cos(a)) * PB
        for j, A in gol.items():
            if abs(j) < abs(i) or (abs(j) == abs(i) and j > i): g = g * (1 - ornk(A, sxp, syp))                      # öndeki tırnağın gölgesi
        im = bpy.data.images.new(f'kart{i}', nw, nh, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; D = np.concatenate([ters_ton(rgb * g[..., None]), al[..., None]], -1)[::-1]; im.pixels.foreach_set(D.astype(F32).ravel()); im.update()
        yc = YER[i][1] + .16; ko = (yc - SON_Y) / -SON_Y; cx, cz = q['x'] * EL * ko, EKSEN + q['y'] * EL * ko; w2, h2 = W / 2 * ko, H / 2 * ko; P = [(cx + dx * math.cos(a) + dz * math.sin(a), yc, cz - dx * math.sin(a) + dz * math.cos(a)) for dx, dz in ((-w2, -h2), (w2, -h2), (w2, h2), (-w2, h2))]
        o = obj(f'kart{i}', P, [(0, 1, 2, 3)], kart_mat(im), False); uv = o.data.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); o.visible_glossy = o.visible_diffuse = o.visible_shadow = False
def kart_mat(im):
    m = bpy.data.materials.new('kart'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); x, e, tr, mx, o = (n.new('ShaderNode' + k) for k in ('TexImage', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial')); x.image = im; x.interpolation = 'Linear'; x.extension = 'CLIP'; L = nt.links.new; L(x.outputs[0], e.inputs[0]); L(x.outputs[1], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); return m
def golgeler(t, site):
    """Sitedeki drop-shadow ölçüsüyle (16 px aşağı, 16 px bulanık) her tırnağın gölgesi, 1280×800 sayfa pikselinde."""
    import json; from PIL import Image, ImageFilter
    gol = G(c2(7.35, 8.15, t)); J = {k['i']: k for k in json.load(open(site))}; px = PB; cik = {}
    if gol <= .002: return cik
    for i, q in J.items():
        al = kart_goruntu(i)[1]; w, h = round(q['w'] * EL * px), round(q['h'] * EL * px); im = Image.new('L', (w + 160, h + 160)); im.paste(Image.fromarray((al * 255).astype('uint8')).resize((w, h), Image.LANCZOS), (80, 96)); im = im.filter(ImageFilter.GaussianBlur(16)).rotate(-9 * i, Image.BICUBIC, expand=True)
        S_ = Image.new('L', (1280, 800)); S_.paste(im, (round(SAYFA[0] + q['x'] * EL * px - im.width / 2), round(SAYFA[1] - q['y'] * EL * px - im.height / 2))); cik[i] = np.asarray(S_).astype(float) / 255 * .22 * gol
    return cik
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'oburyuz-site.json')
BLOB = dict(x=-.55681 * EL, z=EKSEN + .4057 * EL, w=.5104 * EL, y=1.5)      # sayfadaki krom-a ölçüsü
KOP = 6.55
def damla_yol(t): k = G(c2(5.45, 7.35, t)); ko = (BLOB['y'] - SON_Y) / -SON_Y; return np.array([BLOB['x'] * ko * (.86 + .14 * k), BLOB['y'], (seviye(5.4) - .75) * (1 - k) + (EKSEN + (BLOB['z'] - EKSEN) * ko) * k]), .43
def damla_alan(p, t, zs):
    """Yüzeyden yukarı çekilen damla: arkasında sıvı bir ip bırakır, ip ortadan incelip kopar."""
    c, R = damla_yol(t); x, y, z = p[..., 0] - c[0], p[..., 1] - c[1], p[..., 2]; f = np.sqrt(x * x + y * y + (z - c[2]) ** 2) - R; g = G(c2(6.0, 6.5, t)); zz = np.clip(z, zs - .2, c[2]); r = .26 * np.exp(-(c[2] - R * .8 - np.minimum(zz, c[2] - R * .8)) / .22) * (1 - g) + .34 * np.exp(-(zz - zs) / .30) * (1 - .4 * g) + .13 * (1 - g) - .14 * g; d = (np.hypot(x, y) - r) / 1.25
    return smin(f, np.maximum(d, z - c[2]), .16)
def izdus(t, p):
    """Dünya noktası → 1280×800 sayfa pikseli."""
    k = egri(KAM2, min(t, KAM2[-1][0])); d = p[1] - k[1]; f = math.exp(k[6]) / 36 * 1280 / d; return 640 + (p[0] - k[0]) * f, 400 - (p[2] - k[2]) * f + KAY_Y * 1280 * G(c2(4.9, 6.7, t)), f, k[:3]
def blob(t, w, spp, yol):
    """Kopan damla sayfadaki krom biçime (blob.py 'a') açılır. Ayrı geçiş: kamera ve ışık, sahneninkinden blob.py'ninkine yürür; son hâli sitedeki görüntünün aynısıdır."""
    from PIL import Image; c, R = damla_yol(t); k = G(c2(KOP, 7.95, t)); x, y, f, km = izdus(t, c); sc = .52; r0 = R / sc / .903 * 1.02
    P = [(math.cos(a) * (1.05 + .35 * math.sin(2 * a + .6)), .35 * math.sin(a * 1.5), math.sin(a) * (.85 + .25 * math.cos(3 * a)), .42 + .22 * math.sin(a * 2 + 1)) for a in [6.283 * i / 34 for i in range(34)]] + [(1.5, 0, .95, .32), (-1.45, 0, -.8, .38)]
    N = max(64, int(w * .52)); reset(N, N, spp, True); bpy.context.scene.render.image_settings.color_mode = 'RGBA'; studyo2(t); bg = next(q for q in bpy.context.scene.world.node_tree.nodes if q.type == 'BACKGROUND' and q.inputs[0].is_linked); bg.inputs[1].default_value += (1.6 - bg.inputs[1].default_value) * k; lights(False)
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.data.energy *= k
    mb = bpy.data.metaballs.new('m'); mb.resolution = .045; mb.render_resolution = .03; mb.threshold = .45; o = bpy.data.objects.new('m', mb); bpy.context.collection.objects.link(o)
    for X, Y, Z, q in P: e = mb.elements.new(); e.co = (X * k, Y * k, Z * k); e.radius = r0 * (1 - k) + q * 1.35 * k
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); q = bpy.data.objects.new('blob', me); bpy.context.collection.objects.link(q); me.materials.clear(); me.materials.append(mat('krom', '#f2f2f4', .03, metal=1))
    for fc in me.polygons: fc.use_smooth = True
    d = q.modifiers.new('s', 'SMOOTH'); d.factor = .5; d.iterations = 90; v0, v1 = (km - c) / sc, np.array([0, -12., .6]); l0, l1 = np.linalg.norm(v0), np.linalg.norm(v1); v = v0 / l0 * (1 - k) + v1 / l1 * k; D = l0 ** (1 - k) * l1 ** k; v = v / np.linalg.norm(v) * D; cam(tuple(v), (0, 0, 0), 105 / l1 * D)
    ara = yol[:-4] + '.leke.png'; bpy.context.scene.render.filepath = ara; bpy.ops.render.render(write_still=True); im = Image.open(ara).convert('RGBA'); os.remove(ara); im = im.crop(im.getchannel('A').point(lambda g: 255 * (g > 60)).getbbox()); en_ = 2 * R * f * (1 - k) + .5104 * SAYFA[2] * k; return im, x, y, en_
def krom_tirnak(t):
    """Yüzey tırnakları yansıtır, tırnaklar birbirini yansıtmaz (yoksa kromda göz gibi lekeler çıkar)."""
    m = krom('tk'); nt = m.node_tree; n = nt.nodes; L = nt.links.new; o = next(x for x in n if x.type == 'OUTPUT_MATERIAL'); p = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); lp, ge, sc, ad, se, gt, mu, tr, mx = (n.new('ShaderNode' + k) for k in ('LightPath', 'NewGeometry', 'VectorMath', 'VectorMath', 'SeparateXYZ', 'Math', 'Math', 'BsdfTransparent', 'MixShader'))
    sc.operation = 'SCALE'; L(ge.outputs['Incoming'], sc.inputs[0]); L(lp.outputs['Ray Length'], sc.inputs['Scale']); ad.operation = 'ADD'; L(ge.outputs['Position'], ad.inputs[0]); L(sc.outputs[0], ad.inputs[1]); L(ad.outputs[0], se.inputs[0]); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = seviye(t) + .16; L(se.outputs['Z'], gt.inputs[0]); mu.operation = 'MULTIPLY'; L(gt.outputs[0], mu.inputs[0]); L(lp.outputs['Is Glossy Ray'], mu.inputs[1]); L(mu.outputs[0], mx.inputs[0]); L(p.outputs[0], mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); return m
def sahne2(t, w, spp, ince=False):
    s = reset(w, w * 5 // 8, spp, True); s.cycles.adaptive_threshold = .02 if not ince else .012; s.cycles.max_bounces = 6; s.cycles.glossy_bounces = 4; s.cycles.transparent_max_bounces = 24; s.cycles.blur_glossy = .15; s.render.image_settings.color_mode = 'RGBA'; s.render.filter_size = 1.3
    studyo2(t)
    if t < 4.95: tunel(t, krom2('krom', t > 4), ince)
    if t >= ACIK:
        if t < 7.95: _, kutu = tirnaklar(t, krom2('', True, krom_tirnak(t)), ince); deniz(t, krom2('deniz', True), kutu, ince)
        kartlar(t, SITE)
    kamera2(t); return s
AKIS = [(0, 0), (2.0, 2.35), (4.2, 4.68), (5.1, 5.82), (5.6, 6.48), (7.45, 7.72), (8.17, 8.2)]      # izlenen saniye → hikâye saniyesi: girdap çabuk, sıyrılma ağır
def akis(T):
    """Tekdüze kübik (Fritsch–Carlson): hız sürekli, geri gitme yok."""
    x, y = np.array(AKIS, float).T; h, d = np.diff(x), np.diff(y) / np.diff(x); m = np.concatenate([[d[0]], [3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]) for i in range(1, len(h))], [0]]); T = min(max(T, x[0]), x[-1]); i = min(len(h) - 1, int(np.searchsorted(x, T, 'right') - 1)); q = (T - x[i]) / h[i]
    return G(y[i] * (1 + 2 * q) * (1 - q) ** 2 + m[i] * h[i] * q * (1 - q) ** 2 + y[i + 1] * q * q * (3 - 2 * q) + m[i + 1] * h[i] * q * q * (q - 1))
def calistir(sahne, a, w, spp, on, ince, zaman=lambda f, n: akis(f / (n - 1) * AKIS[-1][0]), son=None):
    K = [(None, float(x)) for x in a.split(',')] if ':' not in a else [(f, zaman(f, int(a.split(':')[2]))) for f in range(int(a.split(':')[0]), int(a.split(':')[1]))]
    for f, u in K:
        yol = os.path.abspath(f'{on}{f:03d}.png' if f is not None else f'{on}{u:.3f}.png')
        if f is not None and os.path.exists(yol): continue
        t = time.time(); s = sahne(u, w, spp, ince); t1 = time.time(); s.render.filepath = yol[:-4] + '.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(yol[:-4] + '.tmp.png', yol); son and son(u, yol, w, spp); print(f'KARE t={u:.3f} geometri {t1 - t:.1f} render {time.time() - t1:.1f} sn', flush=True)
def bitir(t, yol, w, spp):
    """Alt katmanlar, sayfadaki sırayla: lekenin gölgesi, leke, tırnakların gölgesi, render."""
    if t < KOP: return
    from PIL import Image, ImageFilter; ust = Image.open(yol).convert('RGBA'); K = w / 1280; alt = Image.new('RGBA', ust.size); im, x, y, en_ = blob(t, w, spp, yol); im = im.resize((max(1, round(en_ * K)), max(1, round(en_ * K * im.height / im.width))), Image.LANCZOS); kat = Image.new('RGBA', ust.size); kat.paste(im, (round(x * K - im.width / 2), round(y * K - im.height / 2)))
    gol = G(c2(7.35, 8.15, t)); A = kat.getchannel('A').filter(ImageFilter.GaussianBlur(19.2 * K)).point(lambda v: v * .18 * gol); g = Image.new('RGBA', ust.size); g.putalpha(A); alt.alpha_composite(g, (0, round(16 * K))) if gol > 0 else None; alt.alpha_composite(kat); G_ = golgeler(t, SITE)
    if G_: A = 1 - np.prod([1 - a for a in G_.values()], axis=0); g = Image.new('RGBA', ust.size); g.putalpha(Image.fromarray((A * 255 + .5).astype('uint8')).resize(ust.size, Image.LANCZOS)); alt.alpha_composite(g)
    alt.alpha_composite(ust); alt.save(yol)
if __name__ == '__main__': calistir(sahne2, sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], 'ince' in sys.argv, son=bitir)
