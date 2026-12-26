import { useEffect, useRef, useState } from "react";
import { DESIGNS } from "../config";
import { duration, money } from "../lib/time";
import type { Draft } from "../App";
import { Fan } from "./Fan";
import { Arrow, Button } from "./ui";

export function Designs({ onBook }: { onBook(p: Partial<Draft>): void }) {
  const rail = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  useEffect(() => {
    const el = rail.current!;
    const on = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    on();
    el.addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { el.removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, []);
  const go = (dir: number) => {
    const el = rail.current!;
    el.scrollBy({ left: dir * (el.firstElementChild as HTMLElement).offsetWidth * 1.05, behavior: "smooth" });
  };
  return (
    <section className="designs" id="tasarimlar">
      <div className="designs-head">
        <h2>Tasarımlar</h2>
        <div>
          <button type="button" className="round" aria-label="Önceki tasarımlar" disabled={edge.start} onClick={() => go(-1)}><Arrow left /></button>
          <button type="button" className="round" aria-label="Sonraki tasarımlar" disabled={edge.end} onClick={() => go(1)}><Arrow /></button>
        </div>
      </div>
      <ul className="rail" ref={rail}>
        {DESIGNS.map((d) => (
          <li key={d.id}>
            <button type="button" className="arch" tabIndex={-1} aria-hidden="true" onClick={() => onBook({ treatmentId: d.id })}><Fan id={d.id} /></button>
            <h3>{d.name}</h3>
            <p>{d.line}</p>
            <div>
              <span><b>{money(d.price)}</b>{duration(d.minutes)}</span>
              <Button aria-label={`${d.name} için saat seç`} onClick={() => onBook({ treatmentId: d.id })}>Saat seç</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
