import { useState, type CSSProperties, type PointerEvent } from "react";
import { CATEGORIES } from "../config";
import { duration, money } from "../lib/time";
import type { Draft } from "../App";
import { ART } from "./art";

export function Services({ onBook }: { onBook(p: Partial<Draft>): void }) {
  const [open, setOpen] = useState(0);
  /** Son iki görsel: yenisi satırın hizasından damla gibi açılarak eskisini örter. */
  const [stack, setStack] = useState([0]);
  const paint = (i: number) => setStack((s) => (s.at(-1) === i ? s : [...s.filter((x) => x !== i).slice(-1), i]));
  const preview = (i: number) => (e: PointerEvent) => { if (e.pointerType === "mouse") paint(i); };

  return (
    <section className="services" id="hizmetler">
      <div className="services-art" aria-hidden="true">
        {stack.map((i) => (
          <img key={i} src={ART[CATEGORIES[i].id]} alt="" style={{ "--from": `${((i + 0.5) / CATEGORIES.length) * 100}%` } as CSSProperties} />
        ))}
      </div>
      <div className="services-list" onPointerLeave={() => paint(open)}>
        <h2>Neye ihtiyacın var?</h2>
        {CATEGORIES.map((c, i) => (
          <article key={c.id} className={i === open ? "is-open" : ""} onPointerEnter={preview(i)}>
            <h3>
              <button type="button" aria-expanded={i === open} aria-controls={`h-${c.id}`} onClick={() => { setOpen(i); paint(i); }}>
                {c.name}
              </button>
            </h3>
            <div className="fold" id={`h-${c.id}`} inert={i !== open}>
              <div>
                <img className="fold-art" src={ART[c.id]} alt="" loading="lazy" />
                <p>{c.line}</p>
                <ul>
                  {c.treatments.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => onBook({ treatmentId: t.id })}>
                        <span>{t.name}</span>
                        <small>{duration(t.minutes)}</small>
                        <b>{money(t.price)}</b>
                        <em>Saat seç</em>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
