import { SALON, treatmentById } from "../config";
import type { Appointment } from "./store";

const digits = (s: string) => s.replace(/\D/g, "");
const real = !SALON.sampleContact;
export const telHref = real && SALON.phone && `tel:+${digits(SALON.phone)}`;
export const waHref = real && (SALON.whatsapp || SALON.phone) && `https://wa.me/${digits(SALON.whatsapp || SALON.phone)}`;
export const igHref = `https://www.instagram.com/${SALON.instagram}/`;
const q = encodeURIComponent(SALON.address);
export const mapEmbed = SALON.address && `https://www.google.com/maps?q=${q}&hl=tr&z=16&output=embed`;
/** Randevudaki yol tarifi ve takvim konumu yalnızca gerçek adresle çıkar. */
export const directions = real && SALON.address && `https://www.google.com/maps/dir/?api=1&destination=${q}`;

/** "+905321234567" -> "0532 123 45 67" */
export function prettyPhone(p: string) {
  const d = digits(p).slice(-10);
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}

export function downloadIcs(a: Appointment) {
  const t = treatmentById(a.treatmentId);
  // Türkiye yıl boyunca UTC+3
  const stamp = (m: number) =>
    new Date(Date.parse(`${a.day}T00:00:00Z`) + (m - 180) * 60_000).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nurefsan Koca Beauty//Randevu//TR", "BEGIN:VEVENT",
    `UID:${a.id}@nk-demo`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART:${stamp(a.time)}`, `DTEND:${stamp(a.time + a.minutes)}`,
    `SUMMARY:${esc(`${t.name}, ${SALON.fullName}`)}`, `DESCRIPTION:${esc(t.category.prep)}`,
    ...(real && SALON.address ? [`LOCATION:${esc(SALON.address)}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT3H", "ACTION:DISPLAY", `DESCRIPTION:${esc(t.name)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const el = Object.assign(document.createElement("a"), { href: url, download: `randevu-${a.day}.ics` });
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
