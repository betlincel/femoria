import { useLayoutEffect, useRef } from "react";

/** Tek dosyalık sürüm kare dizisi taşıyamaz: orada açılış olduğu gibi durur. */
export const SAHNE = import.meta.env.MODE !== "tek";

/** Telefon düzeni, styles.css ile aynı koşul. */
const DAR = "(max-width: 1000px) and (orientation: portrait), (max-width: 560px)";

/** Karelerin üretildiği tuval (uretim/oburyuz2.py, SAYFA) ve sayfadaki ele bağlandığı nokta: elin merkezi ve yüksekliği. */
const TUVAL = {
  masaustu: { en: 1280, boy: 800, x: 640, y: 344.56, el: 457.906, px: 1280, kaynak: sec((i) => (i < 12 || i >= 88 ? i % 2 === 0 : true)) },
  mobil: { en: 408, boy: 900, x: 204, y: 340, el: 343.125, px: 736, kaynak: sec((i) => (i < 12 || i >= 87 ? i % 3 === 0 : i >= 56 && i < 74 ? i % 2 === 0 : true)) },
};
/** Sahnenin durgun yerlerinde kare seyreltildi: dosya sırası → 99 karelik dizideki sırası. */
function sec(f: (i: number) => boolean) { return Array.from({ length: 99 }, (_, i) => i).filter((i) => f(i) || i === 98); }
const adres = (tur: string, n: number) => `${import.meta.env.BASE_URL}dizi-acilis-${tur}/${String(n).padStart(2, "0")}.webp`;

/** Sahne payları, kaydırmanın 0..1 ilerlemesine göre. */
const SON_KARE = 0.9, PERDE = 0.83, BITTI = 0.95;
const yumusak = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function Acilis() {
  const perde = useRef<HTMLDivElement>(null), kare = useRef<HTMLDivElement>(null), tuval = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const kok = document.documentElement, p = perde.current!, k = kare.current!, hero = p.parentElement!, el = hero.querySelector<HTMLElement>(".hand")!, yol = hero.nextElementSibling as HTMLElement;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dar = matchMedia(DAR);
    let u = 0, tasma = 1, x = 0, y = 0, birak: (() => void) | undefined, olu = false;

    /** Son kare sayfadaki elin üstüne piksel piksel oturur. Ortada ise krom ekranı tamamen doldurur: ekran oranı ne olursa olsun kenar açılmaz. */
    const yerlestir = () => {
      const t = TUVAL[dar.matches ? "mobil" : "masaustu"], o = el.offsetHeight / t.el;
      x = el.offsetLeft + el.offsetWidth / 2; y = el.offsetTop + el.offsetHeight / 2;
      k.style.cssText = `width:${t.en * o}px;height:${t.boy * o}px;left:${x - t.x * o}px;top:${y - t.y * o}px;transform-origin:${t.x * o}px ${t.y * o}px`;
      tasma = Math.max(1, x / (t.x * o), (hero.clientWidth - x) / ((t.en - t.x) * o), y / (t.y * o), (hero.clientHeight - y) / ((t.boy - t.y) * o));
      olcekle();
    };
    const olcekle = () => {
      k.style.transform = tasma > 1 ? `scale(${1 + (tasma - 1) * yumusak(0.05, 0.2, u) * (1 - yumusak(0.66, PERDE, u))})` : "";
      k.toggleAttribute("data-yumusak", tasma > 1.02 && (u < 0.2 || u > 0.66)); // ölçek bırakılırken görüntünün kenarı beyaza erir
    };
    const durum = () => {
      const d = u >= BITTI ? "" : u > 0.1 && u < PERDE - 0.01 ? "ic" : "kenar";
      if (d) kok.dataset.sahne = d; else delete kok.dataset.sahne;
      p.style.pointerEvents = u >= PERDE + 0.05 ? "none" : "";
    };
    yerlestir(); durum();
    const ro = new ResizeObserver(yerlestir); ro.observe(hero); ro.observe(el);
    // Klavyeyle perdenin altındaki bir düğmeye gelinirse sahne sonuna geçilir: odak gizli kalmaz
    const odak = (e: FocusEvent) => { if (u < BITTI && (e.target as HTMLElement).matches(":focus-visible")) scrollTo({ top: yol.offsetHeight, behavior: "instant" }); };
    hero.addEventListener("focusin", odak);

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("../lib/kare-dizisi")]).then(([{ gsap }, { ScrollTrigger }, { KareDizisi }]) => {
      if (olu) return;
      gsap.registerPlugin(ScrollTrigger);
      const mm = gsap.matchMedia();
      mm.add({ dar: DAR, hepsi: "all" }, (c) => {
        const tur = c.conditions!.dar ? "mobil" : "masaustu", { kaynak, px } = TUVAL[tur];
        const dizi = new KareDizisi({ canvas: tuval.current!, adet: kaynak.length, url: (i) => adres(tur, i), pencere: tur === "mobil" ? 8 : 14, hat: 6, enCok: px, hazir: () => tuval.current?.setAttribute("data-hazir", "") });
        void dizi.yukle();
        const yakin = (f: number) => kaynak.reduce((en, v, i) => (Math.abs(v - f) < Math.abs(kaynak[en] - f) ? i : en), 0);
        const o = { u: 0 };
        gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: hero.parentElement, start: "top top", end: () => `+=${yol.offsetHeight}`, scrub: tur === "mobil" ? 0.25 : 0.6, invalidateOnRefresh: true } })
          .to(o, { u: 1, duration: 1, onUpdate: () => { u = o.u; dizi.git(yakin(Math.min(1, u / SON_KARE) * 98) / (kaynak.length - 1)); olcekle(); durum(); } }, 0)
          .to(".perde-ipucu", { autoAlpha: 0, duration: 0.04 }, 0.01)
          .to(p, { autoAlpha: 0, duration: 0.09, ease: "power1.inOut" }, PERDE)
          .from(hero.querySelectorAll("h1 span"), { x: (i: number) => (i ? 1 : -1) * innerWidth * 0.06, duration: 0.12, ease: "power2.out" }, PERDE)
          .from(hero.querySelectorAll(".hero-near, .hero-say"), { y: 36, duration: 0.12, ease: "power2.out" }, PERDE);
        return () => { dizi.yokEt(); tuval.current?.removeAttribute("data-hazir"); };
      });
      birak = () => mm.revert();
    });
    return () => { olu = true; birak?.(); ro.disconnect(); hero.removeEventListener("focusin", odak); delete kok.dataset.sahne; };
  }, []);

  return (
    <div className="perde" ref={perde} aria-hidden="true">
      <div className="perde-kare" ref={kare}>
        <picture><source media={DAR} srcSet={adres("mobil", 0)} /><img src={adres("masaustu", 0)} alt="" fetchPriority="high" /></picture>
        <canvas ref={tuval} />
      </div>
      <p className="perde-ipucu">Aşağı kaydır</p>
    </div>
  );
}
