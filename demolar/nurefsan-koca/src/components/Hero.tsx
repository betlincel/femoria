import { useMemo, useState } from "react";
import { DESIGNS, SALON, designById, type DesignId } from "../config";
import { nextFree } from "../lib/availability";
import { useStore } from "../lib/store";
import { duration, hhmm, longDay, money, relative } from "../lib/time";
import type { Draft } from "../App";
import { Button } from "./ui";
import { nail } from "./Fan";
import { statusText } from "./Header";
import { Acilis, SAHNE } from "./Acilis";
import blob from "../assets/krom-a.webp";

/** Elin beş parmağı: her tırnak bir tasarım, dokununca o tasarımla takvime götürür. */
const HAND: [DesignId, number][] = [["french", 0], ["krom", 0], ["kabartma", 0], ["aura", 0], ["kedi", 0]];

export function Hero({ onBook }: { onBook(p: Partial<Draft>): void }) {
  const { appointments } = useStore();
  const [over, setOver] = useState<DesignId | null>(null);
  const first = DESIGNS[0];
  const near = useMemo(() => nextFree(first.minutes, appointments, 3), [appointments, first.minutes]);
  const d = over && designById(over);

  const hero = (
    <section className="hero" id={SAHNE ? undefined : "ust"}>
      <h1><span>nail</span> <span>art</span></h1>
      <div className="hand" onPointerLeave={() => setOver(null)}>
        <img className="hand-blob" src={blob} alt="" />
        {HAND.map(([id, v], i) => (
          <button key={id} type="button" style={{ "--i": i - 2, "--d": Math.abs(i - 2) } as React.CSSProperties}
            aria-label={`${designById(id).name}, saat seç`}
            onPointerEnter={(e) => e.pointerType === "mouse" && setOver(id)} onFocus={() => setOver(id)} onBlur={() => setOver(null)}
            onClick={() => onBook({ treatmentId: id })}>
            <img src={nail(id, v)} alt="" draggable={false} />
          </button>
        ))}
        <p className="hand-tag" aria-hidden="true">{d ? <><b>{d.name}</b> {duration(d.minutes)}, {money(d.price)}</> : "Bir tırnağa dokun, tasarımını seç"}</p>
      </div>
      <div className="hero-near">
        <p>En yakın boş saatler</p>
        <ul>
          {near.map((n) => (
            <li key={n.day}>
              <button type="button" aria-label={`${longDay(n.day)}, ${hhmm(n.time)}`} onClick={() => onBook({ treatmentId: first.id, day: n.day, time: n.time })}>
                <b>{hhmm(n.time)}</b><span>{relative(n.day)}</span>
              </button>
            </li>
          ))}
        </ul>
        <small>{statusText()}</small>
      </div>
      <div className="hero-say">
        <p>{SALON.name} ile tırnaklarını tasarla. Boş saatleri gör, randevunu telefon açmadan al.</p>
        <Button onClick={() => onBook({})}>Randevu al</Button>
      </div>
      {SAHNE && <Acilis />}
    </section>
  );
  // Sahne varken açılış yapışkandır; altındaki boşluk kaydırma mesafesidir
  return SAHNE ? <div className="acilis" id="ust">{hero}<div className="acilis-yol" /></div> : hero;
}
