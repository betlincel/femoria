/**
 * Örnek: yapışkan (sticky) sahne + kaydırmaya bağlı görüntü dizisi + metin zaman çizelgesi.
 * Gerekli: gsap, @gsap/react (kullanıcı onayıyla kurulur) ve cinematic-web/assets/kare-dizisi.ts.
 * Bütçe için tembel yükle: const Sahne = lazy(() => import("./SinematikSahne")); yer tutucu AYNI yükseklikte (260svh)
 * olmalı, yoksa #randevu kayar.
 *
 * CSS:
 *   .sahne { height: 260svh; }                       // kaydırma mesafesi burada, JS'te değil
 *   .sahne-ic { position: sticky; top: 0; height: 100svh; overflow: clip; }
 *   .sahne canvas, .sahne img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
 *   .sahne:has(canvas[data-hazir]) .sahne-ic > img { visibility: hidden; }   // saydam karelerde çift görüntü olmasın
 *   @media (prefers-reduced-motion: reduce) { .sahne { height: auto; } .sahne-ic { position: static; } }
 */
import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { KareDizisi } from "./kare-dizisi";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function SinematikSahne({ kareler, ilk, onBook }: { kareler: { mobil: string[]; masaustu: string[] }; ilk: string; onBook(): void }) {
  const kok = useRef<HTMLElement>(null);
  const tuval = useRef<HTMLCanvasElement>(null);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(
      { genis: "(min-width: 900px)", dar: "(max-width: 899px)", hareket: "(prefers-reduced-motion: no-preference)" },
      (c) => {
        const { genis, hareket } = c.conditions as Record<string, boolean>;
        if (!hareket) return; // <img> ilk kare olarak kalır; metin zaten görünür
        const liste = genis ? kareler.masaustu : kareler.mobil;
        const dizi = new KareDizisi({
          canvas: tuval.current!, adet: liste.length, url: (i) => liste[i],
          pencere: genis ? 14 : 10, hazir: () => tuval.current?.setAttribute("data-hazir", ""),
        });
        // Sahneye bir ekran kala indirmeye başla
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); void dizi.yukle(); } }, { rootMargin: "100% 0px" });
        io.observe(kok.current!);

        const oynat = { p: 0 };
        gsap.timeline({
          defaults: { ease: "none" }, // kaydırmayla bire bir eşleşsin
          scrollTrigger: { trigger: kok.current, start: "top top", end: "bottom bottom", scrub: genis ? 0.6 : true },
        })
          .to(oynat, { p: 1, duration: 1, onUpdate: () => dizi.git(oynat.p) }, 0)
          .fromTo(".sahne-soz", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.15, ease: "power2.out" }, 0.62);

        return () => { io.disconnect(); dizi.yokEt(); tuval.current?.removeAttribute("data-hazir"); };
      },
    );
    return () => mm.revert();
  }, { scope: kok });

  return (
    <section className="sahne" ref={kok} aria-label="Tasarımların tanıtımı">
      <div className="sahne-ic">
        <img src={ilk} alt="" fetchPriority="high" />
        <canvas ref={tuval} aria-hidden="true" />
        {/* GSAP yalnızca sarmalayıcıyı oynatır; .btn'in kendi scale/translate'i serbest kalır */}
        <div className="sahne-soz">
          <button type="button" className="btn" onClick={onBook}>Randevu al</button>
        </div>
      </div>
    </section>
  );
}
