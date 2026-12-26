/**
 * Etkileşimli tek tırnak izleyicisi. Bu dosya yalnızca dinamik import ile yüklenir:
 *   const { izleyici } = await import("./tirnak-izleyici");
 * OrbitControls bilerek yok: connect() canvas'a touch-action:none koyar ve telefonda sayfa kaydırmasını keser.
 */
import {
  Box3, Group, Mesh, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, Texture, Vector3, WebGLRenderer,
  type Material, type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { studyo } from "./krom-studyo";

export interface Izleyici { don(radyan: number): void; yokEt(): void; bilgi(): { ucgen: number; geometri: number; doku: number } }

export async function izleyici(canvas: HTMLCanvasElement, glb: string, kayip: () => void): Promise<Izleyici> {
  const iptal = new AbortController();
  const signal = iptal.signal;
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.toneMapping = NeutralToneMapping; // uretim/lib.py de Khronos PBR Neutral kullanır: iki krom aynı görünür

  const sahne = new Scene();
  const kamera = new PerspectiveCamera(24, 1, 0.1, 50);
  const pmrem = new PMREMGenerator(r);
  const st = studyo();
  const ortam = pmrem.fromScene(st, 0.02);
  bosalt(st);
  pmrem.dispose();
  sahne.environment = ortam.texture;

  const govde = new Group();
  sahne.add(govde);
  let raf = 0, bitti = false;

  const ciz = () => { raf = 0; if (!bitti) r.render(sahne, kamera); };
  const iste = () => { if (!raf && !bitti) raf = requestAnimationFrame(ciz); }; // istek üzerine çizim
  const boyutla = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    kamera.aspect = w / h; kamera.updateProjectionMatrix(); iste();
  };
  const ro = new ResizeObserver(boyutla);
  const yokEt = () => {
    if (bitti) return;
    bitti = true;
    iptal.abort(); ro.disconnect(); cancelAnimationFrame(raf);
    bosalt(govde); ortam.dispose(); r.dispose();
  };

  try {
    const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(glb);
    const kutu = new Box3().setFromObject(g.scene), orta = kutu.getCenter(new Vector3()), boy = kutu.getSize(new Vector3());
    g.scene.position.sub(orta);
    govde.add(g.scene);
    kamera.position.set(0, 0, (Math.max(boy.y, boy.x * 1.6) / 2) / Math.tan((kamera.fov * Math.PI) / 360) * 1.25 + boy.z);
  } catch (e) { yokEt(); throw e; }

  ro.observe(canvas); boyutla();

  const don = (a: number) => { govde.rotation.y += a; iste(); };
  // Dikey hareket sayfanındır; yalnızca yatay sürükleme tırnağı çevirir.
  canvas.style.touchAction = "pan-y";
  let x = 0, tutulan = -1;
  canvas.addEventListener("pointerdown", (e) => { tutulan = e.pointerId; x = e.clientX; canvas.setPointerCapture(e.pointerId); }, { signal });
  canvas.addEventListener("pointermove", (e) => { if (e.pointerId === tutulan) { don((e.clientX - x) * 0.01); x = e.clientX; } }, { signal });
  for (const t of ["pointerup", "pointercancel"] as const) canvas.addEventListener(t, () => { tutulan = -1; }, { signal });
  canvas.addEventListener("keydown", (e) => {
    const y = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (y) { e.preventDefault(); don(y * 0.2); }
  }, { signal });
  canvas.addEventListener("webglcontextlost", () => { yokEt(); kayip(); }, { signal });

  return { don, yokEt, bilgi: () => ({ ucgen: r.info.render.triangles, geometri: r.info.memory.geometries, doku: r.info.memory.textures }) };
}

/** Sahneden çıkarmak yetmez: geometri, malzeme ve dokular ayrı ayrı bırakılır. */
export function bosalt(kok: Object3D) {
  kok.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    n.geometry.dispose();
    for (const m of (Array.isArray(n.material) ? n.material : [n.material]) as Material[]) {
      for (const v of Object.values(m)) if (v instanceof Texture) {
        v.dispose();
        (v.source?.data as ImageBitmap | undefined)?.close?.(); // Texture.dispose() bunu yapmaz
      }
      m.dispose();
    }
  });
}
