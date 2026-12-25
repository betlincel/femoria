import { useState } from "react";
import { HOURS, SALON } from "../config";
import { now, hhmm, toMin, weekday } from "../lib/time";
import { directions, igHref, mapEmbed, prettyPhone, telHref, waHref } from "../lib/links";
import { statusText } from "./Header";
import { LinkButton } from "./ui";

const ORDER = [1, 2, 3, 4, 5, 6, 0];
const NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const all = Object.values(HOURS).filter((h) => h !== null);
const MIN = Math.min(...all.map((h) => toMin(h.open)));
const MAX = Math.max(...all.map((h) => toMin(h.close)));
const pct = (m: number) => ((m - MIN) / (MAX - MIN)) * 100;

export function Visit() {
  const n = now();
  const today = weekday(n.day);
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(SALON.address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  return (
    <section className="visit" id="iletisim">
      <div className="hours">
        <h2>Ne zaman açığız?</h2>
        <p>{statusText()}</p>
        <table>
          <tbody>
            {ORDER.map((d) => {
              const h = HOURS[d];
              return (
                <tr key={d} className={d === today ? "is-today" : ""} aria-current={d === today ? "date" : undefined}>
                  <th scope="row">{NAMES[d]}</th>
                  <td className="bar" aria-hidden="true">
                    {h && <i style={{ left: `${pct(toMin(h.open))}%`, right: `${100 - pct(toMin(h.close))}%` }} />}
                    {h && d === today && n.minutes >= MIN && n.minutes <= MAX && <u style={{ left: `${pct(n.minutes)}%` }} />}
                  </td>
                  <td>{h ? `${hhmm(toMin(h.open))} – ${hhmm(toMin(h.close))}` : "Kapalı"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="place">
        <div className="map">
          {mapEmbed ? (
            <iframe title={`${SALON.fullName} harita`} src={mapEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          ) : (
            <MapPlaceholder />
          )}
        </div>
        <div className="contact">
          <h2>Bize uğra</h2>
          <address>
            {SALON.address || "Salonun açık adresi buraya gelecek."}
            {SALON.sampleContact && <small>Örnek konum. Salonun adresi girilince harita oraya taşınır.</small>}
          </address>
          <div className="row" hidden={SALON.sampleContact || !SALON.address}>
            {directions && <LinkButton href={directions} target="_blank" rel="noreferrer">Yol tarifi al</LinkButton>}
            {!SALON.sampleContact && SALON.address && <button type="button" className="text-btn" onClick={copy}>{copied ? "Adres kopyalandı" : "Adresi kopyala"}</button>}
          </div>
          <ul>
            <li><span>Telefon</span>{telHref ? <a href={telHref}>{prettyPhone(SALON.phone)}</a> : <em>{SALON.phone ? `${prettyPhone(SALON.phone)} (örnek)` : "Numara eklenecek"}</em>}</li>
            <li><span>WhatsApp</span>{waHref ? <a href={waHref} target="_blank" rel="noreferrer">Mesaj yaz</a> : <em>{SALON.phone ? "Numarayla açılacak" : "Numara eklenecek"}</em>}</li>
            <li><span>Instagram</span><a href={igHref} target="_blank" rel="noreferrer">@{SALON.instagram}</a></li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Adres girilene kadar gösterilen, hiçbir yeri temsil etmeyen çizim. */
const MapPlaceholder = () => (
  <div className="map-empty">
    <svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeLinecap="round">
        <path strokeWidth="26" d="M-20 430C160 400 260 330 400 300S650 210 830 190" />
        <path strokeWidth="18" d="M250 -20C270 120 330 210 400 300S520 500 540 620" />
        <path strokeWidth="9" d="M-20 180C100 190 190 170 285 120M90 620C120 520 130 470 150 402M330 200C450 160 560 90 610 -20M462 385C580 400 700 370 830 390M620 226C640 330 690 450 700 620M-20 300C80 300 150 320 205 380M400 300C330 400 310 500 330 620M500 262C480 180 420 100 430 -20" />
      </g>
    </svg>
    <i aria-hidden="true" />
    <p>Adres eklenince Google Haritalar burada açılacak.</p>
  </div>
);
