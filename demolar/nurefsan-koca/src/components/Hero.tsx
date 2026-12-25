import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_TREATMENT, treatmentById } from "../config";
import { nextFree } from "../lib/availability";
import { useStore } from "../lib/store";
import { hhmm, longDay, relative } from "../lib/time";
import type { Draft } from "../App";
import { Button } from "./ui";
import { statusText } from "./Header";
import wide from "../assets/hero-d.webp";
import tall from "../assets/hero-m.webp";
import wideFilm from "../assets/hero-d.mp4";
import tallFilm from "../assets/hero-m.mp4";

const TALL = "(max-width: 1000px) and (orientation: portrait), (max-width: 560px)";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Hero({ onBook }: { onBook(p: Partial<Draft>): void }) {
  const { appointments } = useStore();
  const t = treatmentById(DEFAULT_TREATMENT);
  const near = useMemo(() => nextFree(t.minutes, appointments, 3), [appointments, t.minutes]);
  const film = useRef<HTMLVideoElement>(null);
  const [src] = useState(() => (matchMedia(TALL).matches ? tallFilm : wideFilm));
  // Paletin açılışı: film oynayamazsa (düşük güç modu vb.) son kare zaten altta durur.
  const [phase, setPhase] = useState<"wait" | "film" | "still">(() => (reduced() ? "still" : "wait"));
  useEffect(() => {
    if (phase !== "wait") return;
    const giveUp = setTimeout(() => setPhase((p) => (p === "wait" ? "still" : p)), 1500);
    if (film.current) film.current.playbackRate = 0.8;
    film.current?.play().catch(() => setPhase("still"));
    return () => clearTimeout(giveUp);
  }, [phase]);

  return (
    <section className={`hero is-${phase}`} id="ust">
      <div className="hero-art" aria-hidden="true">
        <picture>
          <source media={TALL} srcSet={tall} />
          <img src={wide} alt="" />
        </picture>
        {phase !== "still" && (
          <video ref={film} src={src} muted playsInline preload="auto" onPlaying={() => setPhase("film")} onEnded={() => setPhase("still")} />
        )}
      </div>
      <div className="hero-text">
        <h1>Kendine bir saat ayır.</h1>
        <p>Hizmetini seç, boş saatleri gör, randevunu telefon açmadan al.</p>
        <Button onClick={() => onBook({})}>Randevu al</Button>
      </div>
      <div className="hero-near">
        <p><strong>{t.name}</strong> için en yakın boş saatler</p>
        <ul>
          {near.map((n) => (
            <li key={n.day}>
              <button type="button" onClick={() => onBook({ treatmentId: t.id, day: n.day, time: n.time })}>
                <b>{hhmm(n.time)}</b>
                <span>{relative(n.day)}</span>
                <small>{longDay(n.day)}</small>
              </button>
            </li>
          ))}
        </ul>
        <p className="hero-status">{statusText()}</p>
      </div>
    </section>
  );
}
