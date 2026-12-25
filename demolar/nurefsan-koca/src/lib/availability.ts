import { CLOSED_DAYS, HOURS, LEAD_MINUTES, SLOT_MINUTES } from "../config";
import { type Day, now, toMin, weekday, addDays } from "./time";
import type { Appointment } from "./store";

export type Level = "past" | "closed" | "full" | "few" | "some" | "plenty";
export interface Slot { time: number; free: boolean }
export interface DayInfo { level: Level; reason?: string; open?: number; close?: number; slots: Slot[]; free: number }

export function openHours(day: Day) {
  const special = CLOSED_DAYS[day.slice(5)];
  if (special) return { closed: special } as const;
  const h = HOURS[weekday(day)];
  return h ? ({ open: toMin(h.open), close: toMin(h.close) } as const) : ({ closed: "Kapalı" } as const);
}

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** DEMO: salonun diğer müşterilerinin randevuları. Veritabanı bağlanınca bu işlev gerçek sorguyla değişir. */
function sampleBusy(day: Day, open: number, close: number): [number, number][] {
  const r = rng(`nk-${day}`);
  r();
  const mood = r();
  const fill = mood < 0.12 ? 1 : mood < 0.32 ? 0.7 : mood < 0.62 ? 0.42 : 0.14;
  const out: [number, number][] = [];
  for (let t = open; t < close; ) {
    const len = [30, 60, 60, 90][Math.floor(r() * 4)];
    if (r() < fill) out.push([t, Math.min(close, t + len)]);
    t += len;
  }
  return out;
}

export function dayInfo(day: Day, minutes: number, appointments: Appointment[], ignoreId?: string): DayInfo {
  const n = now();
  const h = openHours(day);
  if (day < n.day) return { level: "past", slots: [], free: 0 };
  if ("closed" in h) return { level: "closed", reason: h.closed, slots: [], free: 0 };

  const busy = sampleBusy(day, h.open, h.close);
  for (const a of appointments)
    if (a.day === day && a.status === "active" && a.id !== ignoreId) busy.push([a.time, a.time + a.minutes]);

  const slots: Slot[] = [];
  for (let t = h.open; t + minutes <= h.close; t += SLOT_MINUTES) {
    const late = day === n.day && t < n.minutes + LEAD_MINUTES;
    slots.push({ time: t, free: !late && !busy.some(([a, b]) => t < b && t + minutes > a) });
  }
  const free = slots.filter((s) => s.free).length;
  const level: Level = free === 0 ? "full" : free <= 3 ? "few" : free / slots.length < 0.5 ? "some" : "plenty";
  return { level, open: h.open, close: h.close, slots, free };
}

/** Farklı günlerden en yakın boş saatler. */
export function nextFree(minutes: number, appointments: Appointment[], count: number) {
  const out: { day: Day; time: number }[] = [];
  let day = now().day;
  for (let i = 0; i < 40 && out.length < count; i++, day = addDays(day, 1)) {
    const s = dayInfo(day, minutes, appointments).slots.find((x) => x.free);
    if (s) out.push({ day, time: s.time });
  }
  return out;
}

export function salonStatus() {
  const n = now();
  const h = openHours(n.day);
  if (!("closed" in h)) {
    if (n.minutes >= h.open && n.minutes < h.close) return { open: true, until: h.close } as const;
    if (n.minutes < h.open) return { open: false, day: n.day, at: h.open } as const;
  }
  for (let i = 1; i < 15; i++) {
    const d = addDays(n.day, i);
    const x = openHours(d);
    if (!("closed" in x)) return { open: false, day: d, at: x.open } as const;
  }
  return { open: false, day: n.day, at: 600 } as const;
}
