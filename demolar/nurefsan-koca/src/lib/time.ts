/** Günler "YYYY-AA-GG", saatler gün başından dakika olarak tutulur; saat dilimi her yerde İstanbul. */
export type Day = string;

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export function now(): { day: Day; minutes: number } {
  const p = Object.fromEntries(parts.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const utc = (d: Day) => new Date(`${d}T00:00:00Z`);
export const addDays = (d: Day, n: number): Day => {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const weekday = (d: Day) => utc(d).getUTCDay();
export const mondayOf = (d: Day) => addDays(d, -((weekday(d) + 6) % 7));
export const daysBetween = (a: Day, b: Day) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);
export const dayNumber = (d: Day) => utc(d).getUTCDate();

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("tr-TR", { ...o, timeZone: "UTC" });
  return (d: Day) => f.format(utc(d));
};
export const longDay = fmt({ day: "numeric", month: "long", weekday: "long" });
export const dayMonth = fmt({ day: "numeric", month: "long" });
export const monthName = fmt({ month: "long" });
export const shortMonth = fmt({ month: "short" });
export const fullDate = fmt({ day: "numeric", month: "long", year: "numeric" });
export const weekdayName = fmt({ weekday: "long" });

export const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;

export function duration(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return [h && `${h} sa`, m && `${m} dk`].filter(Boolean).join(" ");
}
export const money = (n: number) => `${new Intl.NumberFormat("tr-TR").format(n)} TL`;

export function relative(d: Day) {
  const n = daysBetween(now().day, d);
  if (n === 0) return "Bugün";
  if (n === 1) return "Yarın";
  if (n > 1) return `${n} gün sonra`;
  return `${-n} gün önce`;
}
