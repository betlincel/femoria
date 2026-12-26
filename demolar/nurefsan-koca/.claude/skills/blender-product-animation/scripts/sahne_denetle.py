"""Açık sahneyi görüntü dizisi kurallarına göre denetler. RENDER ALMAZ.

Kendi üretim betiğinde, render'dan hemen önce:
    import sys; sys.path.insert(0, "<skill>/scripts")
    from sahne_denetle import denetle; denetle(bpy.context.scene, seffaf=True)
"""
import bpy


def denetle(s, seffaf=True, sert=True):
    r, c, h = s.render, s.cycles, []
    def bak(kosul, mesaj):
        if not kosul: h.append(mesaj)
    bak(r.engine == "CYCLES", f"motor {r.engine}: krom yansıması için CYCLES")
    bak(s.camera is not None, "kamera yok")
    bak(not c.use_animated_seed, "use_animated_seed açık: gürültü kare kare kıpırdar (yalnızca denoise kapalıyken istenebilir)")
    bak(c.sample_clamp_indirect > 0, "sample_clamp_indirect 0: kromda parlak nokta (firefly) riski")
    bak(c.glossy_bounces >= 4, f"glossy_bounces {c.glossy_bounces}: birbirini yansıtan kromlar kararır")
    bak(r.film_transparent == seffaf, f"film_transparent {r.film_transparent}, beklenen {seffaf}")
    bak(r.use_persistent_data, "use_persistent_data kapalı: her karede sahne yeniden yüklenir")
    im = r.image_settings
    if seffaf: bak(im.color_mode == "RGBA", f"color_mode {im.color_mode}: saydamlık kaybolur")
    bak(im.file_format in {"PNG", "OPEN_EXR"}, f"{im.file_format}: ana kare kayıpsız olmalı, WebP sonra üretilir")
    bak(not (r.use_placeholder and r.use_overwrite), "use_placeholder açık ama use_overwrite da açık: paralel süreçler birbirinin karesini ezer")
    if s.camera and s.camera.data.dof.use_dof:
        bak(s.camera.data.dof.focus_object is not None, "DOF açık ama focus_object yok: kamera hareketinde netlik kayar")
    for o in s.objects:
        if o.type == "META": h.append(f"{o.name}: metaball doğrudan render ediliyor; ağa çevirip yumuşat")
    for m in h: print("  ✗", m)
    print("sahne denetimi:", "sorun yok" if not h else f"{len(h)} sorun")
    if h and sert: raise SystemExit(1)
    return h


if __name__ == "__main__":
    denetle(bpy.context.scene)
