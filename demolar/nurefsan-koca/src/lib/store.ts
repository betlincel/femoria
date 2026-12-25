/**
 * DEMO veri katmanı: her şey bu tarayıcının localStorage'ında durur.
 * Veritabanına geçerken yalnızca bu dosyadaki işlevler değişir (kullanıcı, randevu ekle/taşı/iptal).
 */
import { useSyncExternalStore } from "react";
import { treatmentById } from "../config";
import { addDays, now, type Day } from "./time";
import { dayInfo } from "./availability";

export interface User { phone: string; name: string; note: string }
export interface Appointment {
  id: string; phone: string; treatmentId: string; day: Day; time: number; minutes: number; price: number;
  note: string; status: "active" | "cancelled";
}
interface State { users: User[]; appointments: Appointment[]; session: string | null }

const KEY = "nk-demo-v1";
const empty: State = { users: [], appointments: [], session: null };

function load(): State {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return empty;
  }
}
let state = load();
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* gizli sekme: oturum boyunca bellekte kalır */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
addEventListener("storage", (e) => {
  if (e.key === KEY) { state = load(); listeners.forEach((l) => l()); }
});

export const useStore = () => useSyncExternalStore(subscribe, () => state);
export const currentUser = (s: State) => s.users.find((u) => u.phone === s.session) ?? null;

/** Giriş penceresi kapandığı anda bileşen henüz yenilenmemiş olabilir; güncel oturumu doğrudan okur. */
export const sessionPhone = () => state.session;

const id = () => Math.random().toString(36).slice(2, 10);

export const findUser = (phone: string) => state.users.find((u) => u.phone === phone);
export const signIn = (phone: string) => set({ session: phone });
export const signOut = () => set({ session: null });
export function register(phone: string, name: string) {
  set({ users: [...state.users.filter((u) => u.phone !== phone), { phone, name, note: "" }], session: phone });
}
export const updateUser = (phone: string, patch: Partial<Pick<User, "name" | "note">>) =>
  set({ users: state.users.map((u) => (u.phone === phone ? { ...u, ...patch } : u)) });

const isFree = (day: Day, time: number, minutes: number, ignoreId?: string) =>
  dayInfo(day, minutes, state.appointments, ignoreId).slots.some((s) => s.time === time && s.free);

/** Saat o arada dolduysa null döner. */
export function book(phone: string, treatmentId: string, day: Day, time: number, note: string): Appointment | null {
  const t = treatmentById(treatmentId);
  if (!isFree(day, time, t.minutes)) return null;
  const a: Appointment = { id: id(), phone, treatmentId, day, time, minutes: t.minutes, price: t.price, note, status: "active" };
  set({ appointments: [...state.appointments, a] });
  return a;
}
export function reschedule(apptId: string, day: Day, time: number): Appointment | null {
  const a = state.appointments.find((x) => x.id === apptId);
  if (!a || !isFree(day, time, a.minutes, a.id)) return null;
  const moved = { ...a, day, time };
  set({ appointments: state.appointments.map((x) => (x.id === apptId ? moved : x)) });
  return moved;
}
export const cancel = (apptId: string) =>
  set({ appointments: state.appointments.map((x) => (x.id === apptId ? { ...x, status: "cancelled" } : x)) });

/** Sunum için geçmişi olan hazır bir hesap. */
export const SAMPLE_PHONE = "5550000000";
export function signInSample() {
  if (findUser(SAMPLE_PHONE)) return signIn(SAMPLE_PHONE);
  const today = now().day;
  const past = (n: number, time: number, treatmentId: string): Appointment => {
    const t = treatmentById(treatmentId);
    let day = addDays(today, -n);
    if (new Date(`${day}T00:00:00Z`).getUTCDay() === 0) day = addDays(day, -1);
    return { id: id(), phone: SAMPLE_PHONE, treatmentId, day, time, minutes: t.minutes, price: t.price, note: "", status: "active" };
  };
  const appts = [past(24, 14 * 60, "ipek-klasik"), past(52, 11 * 60, "kalici-oje"), past(75, 16 * 60, "kas-laminasyon")];
  set({
    users: [...state.users, { phone: SAMPLE_PHONE, name: "Elif Örnek", note: "" }],
    appointments: [...state.appointments, ...appts],
    session: SAMPLE_PHONE,
  });
  for (let i = 2, left = [["ipek-klasik", 2], ["cilt-klasik", 12]] as [string, number][]; i < 34 && left.length; i++) {
    const [tid, min] = left[0];
    if (i < min) continue;
    const day = addDays(today, i);
    const s = dayInfo(day, treatmentById(tid).minutes, state.appointments).slots.filter((x) => x.free);
    if (s.length > 2) { book(SAMPLE_PHONE, tid, day, s[Math.floor(s.length / 2)].time, ""); left = left.slice(1); }
  }
}
