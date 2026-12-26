"""Zamana bağlı sıvı krom: damlalar birleşir ve beş yuvaya ayrılır. Blender 5.x (bpy) içindir.

  python sivi_krom.py            # RENDER ALMAZ: her karede topoloji ve hareket ölçer

Render betiğinde kullanımı (yalnızca kullanıcı onayıyla): kur() ile sahneyi aç, uretim/nlib.py
içindeki studio(), lights() ve cam() ile ışık ve kamera ekle, her karede ayarla(o, f) çağır.

Hareket f karesinin saf fonksiyonudur (durum taşımaz): kareler herhangi bir sırada, paralel
süreçlerde üretilebilir ve tek kare yeniden alınabilir.
"""
import argparse, math, sys
import bpy

KARE = 90          # dizideki toplam kare
N = 26             # damla sayısı; her tırnağa 4-5 damla düşer
YUVA = [-2.2, -1.1, 0.0, 1.1, 2.2]   # beş tırnağın x konumu
VOKSEL = .05       # küçüldükçe pürüz azalır, süre artar; en küçük ayrıntının ≤ 1/3'ü


def yumusak(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * t * (t * (6 * t - 15) + 10)   # C2 sürekli: ivmede sıçrama yok


def damlalar(p):
    """p: 0..1 ilerleme → [(x, y, z, yarıçap)]"""
    cikis = []
    for i in range(N):
        f = i / (N - 1)
        # A: yatay akan şerit
        ax, az = -2.6 + 5.2 * f, -.9 + .22 * math.sin(f * 7 + p * 2.4)
        ar = .30 + .12 * math.sin(f * 11 + 1)
        # B: yuvada dik sütun
        y = i % 5
        kat = (i // 5) / ((N - 1) // 5)
        bx, bz, br = YUVA[y], -.7 + 1.7 * kat, .36 - .12 * kat
        # ortadaki parmak önce, kenarlar sonra kopar (kademeli)
        g = .06 * abs(y - 2)
        k = yumusak(.18 + g, .78 + g, p)
        yay = .35 * math.sin(math.pi * k)          # düz çizgi değil, yay
        cikis.append((ax + (bx - ax) * k, -yay * .4, az + (bz - az) * k + yay * .5, ar + (br - ar) * k))
    return cikis


def dugum_agaci(malzeme):
    """Nokta bulutu → SDF ızgarası → yumuşatma → ağ. Metaball'a göre: geçişler daha pürüzsüz, süre öngörülebilir."""
    g = bpy.data.node_groups.new("sivi", "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n, L = g.nodes, g.links.new
    gi, go = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    mp, r = n.new("GeometryNodeMeshToPoints"), n.new("GeometryNodeInputNamedAttribute")
    r.data_type = "FLOAT"; r.inputs["Name"].default_value = "yaricap"
    sdf, ort, ag = n.new("GeometryNodePointsToSDFGrid"), n.new("GeometryNodeSDFGridMean"), n.new("GeometryNodeGridToMesh")
    dol = n.new("GeometryNodeSDFGridFillet")
    sdf.inputs["Voxel Size"].default_value = VOKSEL
    dol.inputs["Iterations"].default_value = 6      # içbükey birleşimleri doldurur: sıvı boynu
    ort.inputs["Width"].default_value = 2; ort.inputs["Iterations"].default_value = 3
    ag.inputs["Threshold"].default_value = 0
    duz, mal = n.new("GeometryNodeSetShadeSmooth"), n.new("GeometryNodeSetMaterial")
    mal.inputs["Material"].default_value = malzeme
    L(gi.outputs[0], mp.inputs["Mesh"]); L(r.outputs["Attribute"], sdf.inputs["Radius"])
    L(mp.outputs[0], sdf.inputs["Points"]); L(sdf.outputs[0], dol.inputs["Grid"]); L(dol.outputs[0], ort.inputs["Grid"])
    L(ort.outputs[0], ag.inputs["Grid"]); L(ag.outputs[0], duz.inputs[0]); L(duz.outputs[0], mal.inputs[0]); L(mal.outputs[0], go.inputs[0])
    return g


def krom():
    m = bpy.data.materials.new("krom")
    p = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED") if m.node_tree else None
    if p is None:                    # 6.0'da use_nodes kalkacak; 5.x'te gerekiyorsa aç
        m.use_nodes = True
        p = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (.89, .89, .90, 1)   # doğrusal; nötr metal
    p.inputs["Metallic"].default_value = 1
    p.inputs["Roughness"].default_value = .03
    return m


def kur():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    me = bpy.data.meshes.new("nokta"); me.vertices.add(N)
    me.attributes.new("yaricap", "FLOAT", "POINT")
    o = bpy.data.objects.new("sivi", me); s.collection.objects.link(o)
    o.modifiers.new("sivi", "NODES").node_group = dugum_agaci(krom())
    return s, o


def ayarla(o, f):
    d = damlalar(f / (KARE - 1))
    me = o.data
    me.vertices.foreach_set("co", [v for x in d for v in x[:3]])
    me.attributes["yaricap"].data.foreach_set("value", [x[3] for x in d])
    me.update(); o.update_tag()
    bpy.context.view_layer.update()


def adalar(me):
    """Bağlı parça sayısı: sıvının kaça bölündüğü."""
    ata = list(range(len(me.vertices)))
    def bul(a):
        while ata[a] != a: ata[a] = ata[ata[a]]; a = ata[a]
        return a
    for e in me.edges:
        a, b = bul(e.vertices[0]), bul(e.vertices[1])
        if a != b: ata[a] = b
    return sum(1 for i in range(len(ata)) if bul(i) == i)


def denetle(o, adim):
    dg, onceki, sonuc = bpy.context.evaluated_depsgraph_get(), None, []
    for f in range(0, KARE, adim):
        ayarla(o, f); dg.update()
        e = o.evaluated_get(dg); me = e.to_mesh()
        n, ada = len(me.vertices), adalar(me) if len(me.vertices) else 0
        e.to_mesh_clear()
        d = damlalar(f / (KARE - 1))
        hiz = max(math.dist(a[:3], b[:3]) for a, b in zip(d, onceki)) / adim if onceki else 0
        onceki = d; sonuc.append((f, n, ada, hiz))
        print(f"kare {f:3d}  köşe {n:6d}  parça {ada}  en hızlı damla {hiz:.3f} birim/kare")
    son = sonuc[-1]
    assert all(n for _, n, _, _ in sonuc), "boş kare var"
    assert sonuc[0][2] == 1 and son[2] == 5, f"beklenen 1 → 5 parça, bulunan {sonuc[0][2]} → {son[2]}"
    print("TAMAM: tek parça başlıyor, beş parça bitiyor, boş kare yok")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Sıvı krom hareketini render almadan denetler")
    a.add_argument("--adim", type=int, default=6, help="kaç karede bir ölçülsün")
    a = a.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    denetle(kur()[1], a.adim)
