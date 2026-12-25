import { useState, type FormEvent } from "react";
import { SALON, treatmentById } from "../config";
import { cancel, currentUser, signOut, updateUser, useStore, type Appointment } from "../lib/store";
import { dayMonth, dayNumber, duration, fullDate, hhmm, money, now, relative, monthName, weekdayName } from "../lib/time";
import { directions, downloadIcs } from "../lib/links";
import type { Draft } from "../App";
import { ART } from "./art";
import { Button, LinkButton } from "./ui";

export function Account({ onBook, onSignIn }: { onBook(p: Partial<Draft>): void; onSignIn(): void }) {
  const state = useStore();
  const user = currentUser(state);
  if (!user)
    return (
      <main className="account account-out">
        <h1>Randevuların burada durur</h1>
        <p>Giriş yapınca yaklaşan ve geçmiş randevularını görür, saatini kendin değiştirirsin.</p>
        <Button onClick={onSignIn}>Giriş yap</Button>
      </main>
    );

  const n = now();
  const mine = state.appointments.filter((a) => a.phone === user.phone && a.status === "active");
  const key = (a: Appointment) => `${a.day}${String(a.time).padStart(4, "0")}`;
  const isPast = (a: Appointment) => a.day < n.day || (a.day === n.day && a.time + a.minutes <= n.minutes);
  const next = mine.filter((a) => !isPast(a)).sort((a, b) => key(a).localeCompare(key(b)));
  const past = mine.filter(isPast).sort((a, b) => key(b).localeCompare(key(a)));

  return (
    <main className="account">
      <div className="account-head">
        <h1>Merhaba {user.name.split(" ")[0]}</h1>
        <Button kind="line" onClick={() => { signOut(); location.hash = "#ust"; }}>Çıkış yap</Button>
      </div>

      <section aria-labelledby="yaklasan">
        <h2 id="yaklasan">Yaklaşan randevular</h2>
        {next.length === 0 && (
          <div className="none">
            <p>Yaklaşan randevun yok. Boş günlere bakıp hemen bir saat ayırabilirsin.</p>
            <Button onClick={() => onBook({})}>Randevu al</Button>
          </div>
        )}
        {next.map((a, i) => <Upcoming key={a.id} a={a} big={i === 0} onMove={() => onBook({ treatmentId: a.treatmentId, moveId: a.id })} />)}
      </section>

      <div className="account-low">
        <section aria-labelledby="gecmis">
          <h2 id="gecmis">Geçmiş</h2>
          {past.length === 0 ? <p className="soft">Tamamlanan randevuların burada birikir.</p> : (
            <ul className="past">
              {past.map((a) => {
                const t = treatmentById(a.treatmentId);
                return (
                  <li key={a.id}>
                    <img src={ART[t.category.id]} alt="" />
                    <p><strong>{t.name}</strong><span>{fullDate(a.day)}, {money(a.price)}</span></p>
                    <button type="button" className="text-btn" onClick={() => onBook({ treatmentId: a.treatmentId })}>Tekrar al</button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Profile key={user.phone} phone={user.phone} name={user.name} note={user.note} />
      </div>
    </main>
  );
}

function Upcoming({ a, big, onMove }: { a: Appointment; big: boolean; onMove(): void }) {
  const t = treatmentById(a.treatmentId);
  const [asking, setAsking] = useState(false);
  const started = a.day === now().day && a.time <= now().minutes;
  return (
    <article className={`appt ${big ? "appt-big" : ""}`}>
      <img src={ART[t.category.id]} alt="" />
      <div className="appt-date">
        <b>{dayNumber(a.day)}</b>
        <span>{monthName(a.day)}, {weekdayName(a.day)}</span>
      </div>
      <div className="appt-body">
        <p className="appt-rel">{started ? "Şu an" : relative(a.day)}</p>
        <h3>{t.name}</h3>
        <p>{hhmm(a.time)} – {hhmm(a.time + a.minutes)} ({duration(a.minutes)}), {money(a.price)}</p>
        {a.note && <p className="soft">Notun: {a.note}</p>}
        {big && <p className="appt-prep"><strong>Gelmeden önce</strong> {t.category.prep}</p>}
        {asking ? (
          <div className="ask" role="alertdialog" aria-label="Randevu iptali">
            <p>{dayMonth(a.day)}, {hhmm(a.time)} randevun iptal edilsin mi? Saat başkasına açılır.</p>
            <div className="row">
              <Button onClick={() => cancel(a.id)}>Randevuyu iptal et</Button>
              <Button kind="line" autoFocus onClick={() => setAsking(false)}>Vazgeç</Button>
            </div>
          </div>
        ) : (
          <div className="row">
            {!started && <Button kind={big ? "solid" : "line"} onClick={onMove}>Saati değiştir</Button>}
            <Button kind="line" onClick={() => downloadIcs(a)}>Takvime ekle</Button>
            {directions && <LinkButton kind="line" href={directions} target="_blank" rel="noreferrer">Yol tarifi</LinkButton>}
            {!started && <button type="button" className="text-btn" onClick={() => setAsking(true)}>İptal et</button>}
          </div>
        )}
      </div>
    </article>
  );
}

function Profile({ phone, name, note }: { phone: string; name: string; note: string }) {
  const [form, setForm] = useState({ name, note });
  const [saved, setSaved] = useState(false);
  const edit = (p: Partial<typeof form>) => { setForm((f) => ({ ...f, ...p })); setSaved(false); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    updateUser(phone, { name: form.name.trim() || name, note: form.note.trim() });
    setSaved(true);
  };
  return (
    <section aria-labelledby="bilgi">
      <h2 id="bilgi">Bilgilerim</h2>
      <form className="profile" onSubmit={submit}>
        <label className="field"><span>Ad soyad</span><input value={form.name} maxLength={60} autoComplete="name" onChange={(e) => edit({ name: e.target.value })} /></label>
        <label className="field"><span>Cep telefonu</span><input value={`+90 ${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6, 8)} ${phone.slice(8)}`} readOnly /></label>
        <label className="field"><span>{SALON.name.split(" ")[0]} bilsin</span>
          <textarea rows={3} maxLength={300} value={form.note} placeholder="Tercihlerin, sevdiğin tonlar, hassasiyetlerin" onChange={(e) => edit({ note: e.target.value })} />
        </label>
        <Button type="submit">{saved ? "Kaydedildi" : "Kaydet"}</Button>
      </form>
    </section>
  );
}
