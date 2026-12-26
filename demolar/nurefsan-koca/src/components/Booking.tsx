import { useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { DESIGNS, PAGES, PREP, SLOT_MINUTES, WEEKS_PER_PAGE, WORKS, designById } from "../config";
import { dayInfo, type DayInfo, type Slot } from "../lib/availability";
import { book, currentUser, reschedule, sessionPhone, useStore, type Appointment } from "../lib/store";
import { addDays, dayMonth, dayNumber, daysBetween, duration, hhmm, longDay, mondayOf, money, now, shortMonth, type Day } from "../lib/time";
import { downloadIcs } from "../lib/links";
import { puff } from "../lib/dust";
import type { Draft } from "../App";
import { Arrow, Button } from "./ui";
import { Thumb } from "./Fan";
import bol from "../assets/gun-bol.webp";
import orta from "../assets/gun-orta.webp";
import az from "../assets/gun-az.webp";
import dolu from "../assets/gun-dolu.webp";
import secili from "../assets/gun-secili.webp";

const NAIL: Partial<Record<DayInfo["level"], string>> = { plenty: bol, some: orta, few: az, full: dolu };
const WEEK = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const LEGEND = [
  [bol, "Bol boş saat"], [orta, "Yarı dolu"], [az, "Son birkaç saat"], [dolu, "Doldu"],
] as const;

const dayParts = (slots: Slot[]) => [
  { name: "Sabah", slots: slots.filter((s) => s.time < 720) },
  { name: "Öğleden sonra", slots: slots.filter((s) => s.time >= 720 && s.time < 1020) },
  { name: "Akşamüstü", slots: slots.filter((s) => s.time >= 1020) },
].filter((p) => p.slots.length);

interface Props {
  draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>;
  askAuth(then?: () => void): void; onAccount(): void;
}

export function Booking({ draft, setDraft, askAuth, onAccount }: Props) {
  const state = useStore();
  const { appointments } = state;
  const moving = appointments.find((a) => a.id === draft.moveId) ?? null;
  const t = designById(moving?.treatmentId ?? draft.treatmentId);
  const today = now().day;
  const first = mondayOf(today);

  const [page, setPage] = useState(0);
  const [note, setNote] = useState("");
  const [done, setDone] = useState<Appointment | null>(null);
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);

  // Takvim ilk göründüğünde tırnaklar bir kez boyanır.
  const box = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOpened(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  // Dışarıdan (ana ekran, hizmet listesi, hesap) yeni bir seçim gelince sonuç ekranını kapat.
  useEffect(() => {
    if (!draft.day) return;
    setDone(null);
    setPage(Math.min(PAGES - 1, Math.floor(daysBetween(first, draft.day) / (WEEKS_PER_PAGE * 7))));
  }, [draft.day, first]);
  useEffect(() => { setDone(null); setError(""); }, [draft.treatmentId, draft.moveId]);

  const start = addDays(first, page * WEEKS_PER_PAGE * 7);
  const days = useMemo(
    () => Array.from({ length: WEEKS_PER_PAGE * 7 }, (_, i) => {
      const day = addDays(start, i);
      return { day, info: dayInfo(day, t.minutes, appointments, moving?.id) };
    }),
    [start, t.minutes, appointments, moving?.id],
  );
  const picked = draft.day ? dayInfo(draft.day, t.minutes, appointments, moving?.id) : null;

  const mirror = useRef<HTMLDivElement>(null);
  const pickDay = (el: HTMLElement, day: Day, level: string) => {
    puff(el, level, 44);
    setError("");
    setDone(null);
    setDraft((d) => ({ ...d, day, time: null }));
    if (matchMedia("(max-width: 900px)").matches) requestAnimationFrame(() => mirror.current?.scrollIntoView({ block: "start" }));
  };

  const confirm = () => {
    const { day, time } = draft;
    if (!day || time === null) return;
    const finish = (phone: string) => {
      const a = moving ? reschedule(moving.id, day, time) : book(phone, t.id, day, time, note.trim());
      if (!a) {
        setDraft((d) => ({ ...d, time: null }));
        setError("Bu saat az önce doldu. Aynı günden başka bir saat seçebilirsin.");
        return;
      }
      setDraft((d) => ({ ...d, day: null, time: null, moveId: null, treatmentId: t.id }));
      setNote("");
      setError("");
      requestAnimationFrame(() => {
        setDone(a);
        const m = mirror.current;
        m?.focus({ preventScroll: true });
        if (m && m.getBoundingClientRect().top < 60) m.scrollIntoView({ block: "start" });
      });
    };
    const user = currentUser(state);
    if (user) finish(user.phone);
    else askAuth(() => { const phone = sessionPhone(); if (phone) finish(phone); });
  };

  return (
    <section className="booking" id="randevu">
      <div className="booking-head">
        <h2>{moving ? "Yeni saatini seç" : "Gününü seç"}</h2>
        <p>
          {moving
            ? `${t.name} randevun şu an ${dayMonth(moving.day)}, ${hhmm(moving.time)}. Yeni saati onaylayana kadar yerin duruyor.`
            : "Oje ne kadar doluysa gün o kadar boş. Çıplak tırnak, dolmuş gün demek."}
        </p>
      </div>

      <div className={`book ${opened ? "is-open" : ""}`} ref={box}>
        <div className="tray">
          <div className="pick">
            <button type="button" className="pick-now" aria-expanded={choosing} disabled={!!moving} onClick={() => setChoosing((v) => !v)}>
              <Thumb id={t.id} />
              <span>{t.name}</span>
              <small>{duration(t.minutes)}, {money(t.price)}</small>
              {!moving && <em>{choosing ? "Kapat" : "Değiştir"}</em>}
            </button>
            {choosing && (
              <div className="pick-list">
                {([["Nurefşan’ın işleri", WORKS], ["Diğer tasarımlar", DESIGNS]] as const).map(([title, list]) => (
                <fieldset key={title}>
                <legend>{title}</legend>
                {list.map((x) => (
                  <label key={x.id}>
                    <input type="radio" name="tasarim" checked={x.id === t.id}
                      onChange={() => setDraft((d) => ({ ...d, treatmentId: x.id, time: null }))}
                      onClick={() => setChoosing(false)} />
                    <Thumb id={x.id} /><span>{x.name}</span><small>{duration(x.minutes)}</small><b>{money(x.price)}</b>
                  </label>
                ))}
                </fieldset>
                ))}
              </div>
            )}
          </div>

          <div className="cal-nav">
            <button type="button" className="round" aria-label="Önceki haftalar" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><Arrow left /></button>
            <h3 aria-live="polite">{dayMonth(page ? start : today)} – {dayMonth(addDays(start, WEEKS_PER_PAGE * 7 - 1))}</h3>
            <button type="button" className="round" aria-label="Sonraki haftalar" disabled={page === PAGES - 1} onClick={() => setPage((p) => p + 1)}><Arrow /></button>
          </div>

          <div className="days">
            {WEEK.map((w) => <span key={w} className="days-week" aria-hidden="true">{w}</span>)}
            {days.map(({ day, info }, i) => {
              const src = draft.day === day ? secili : NAIL[info.level];
              const can = info.free > 0;
              const label = info.level === "closed" ? info.reason : info.level === "past" ? "geçti" : can ? `${info.free} boş saat` : "doldu";
              const n = dayNumber(day);
              return (
                <button
                  key={day} type="button" disabled={!can}
                  className={`day day-${info.level}`} style={{ "--n": (i % 7) + Math.floor(i / 7), "--nail": src && `url("${src}")` } as CSSProperties} aria-pressed={draft.day === day}
                  aria-label={`${longDay(day)}, ${label}`} data-tip={info.level === "past" ? undefined : label}
                  onClick={(e) => pickDay(e.currentTarget, day, info.level)}
                >
                  {src && <img src={src} alt="" draggable={false} />}
                  <b>{n}</b>
                  {(n === 1 || day === today) && <small>{day === today ? "Bugün" : shortMonth(day)}</small>}
                </button>
              );
            })}
          </div>

          <ul className="legend">
            {LEGEND.map(([src, name]) => <li key={name}><img src={src} alt="" />{name}</li>)}
            <li><i />Kapalı</li>
          </ul>
        </div>

        <div className="mirror" ref={mirror} tabIndex={-1} aria-live="polite">
          {done ? (
            <Done a={done} onAccount={onAccount} onAgain={() => setDone(null)} />
          ) : !draft.day || !picked ? (
            <div className="mirror-empty">
              <p>Soldan bir gün seç, saatleri burada açılsın.</p>
            </div>
          ) : (
            <div className="mirror-day" key={draft.day}>
              <h3>{longDay(draft.day)}</h3>
              {picked.open !== undefined && (
                <p>Salon {hhmm(picked.open)} ile {hhmm(picked.close!)} arası açık. {t.name} {duration(t.minutes)} sürüyor.</p>
              )}
              {error && <p className="error" role="alert">{error}</p>}
              {dayParts(picked.slots).map((p) => (
                <fieldset key={p.name} className="slots">
                  <legend>{p.name}</legend>
                  <div>
                    {p.slots.map((s) => (
                      <label key={s.time} className={s.free ? "" : "is-taken"}>
                        <input type="radio" name="saat" disabled={!s.free} checked={draft.time === s.time}
                          onChange={() => { setError(""); setDraft((d) => ({ ...d, time: s.time })); }} />
                        <span>{hhmm(s.time)}</span>
                        {!s.free && <small className="sr">dolu</small>}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div className={`sum ${draft.time !== null ? "is-ready" : ""}`}>
                {draft.time === null ? (
                  <p>Üstü çizili saatler dolu. Her {SLOT_MINUTES} dakikada bir başlangıç var.</p>
                ) : (
                  <>
                    <p>
                      <strong>{hhmm(draft.time)} – {hhmm(draft.time + t.minutes)}</strong>
                      <span>{t.name}, {money(t.price)}</span>
                    </p>
                    {!moving && (
                      <label className="field">
                        <span>Not (isteğe bağlı)</span>
                        <input value={note} maxLength={160} placeholder="Örneğin: eski kalıcı ojem var" onChange={(e) => setNote(e.target.value)} />
                      </label>
                    )}
                    <Button onClick={confirm}>{moving ? "Yeni saati onayla" : "Randevuyu onayla"}</Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Done({ a, onAccount, onAgain }: { a: Appointment; onAccount(): void; onAgain(): void }) {
  const t = designById(a.treatmentId);
  return (
    <div className="done">
      <div className="done-nail"><img src={secili} alt="" /><b>{dayNumber(a.day)}</b></div>
      <h3>Yerin ayrıldı</h3>
      <p className="done-when">{longDay(a.day)}, {hhmm(a.time)}</p>
      <p>{t.name}, {duration(a.minutes)}, {money(a.price)}</p>
      <p className="done-prep"><strong>Gelmeden önce</strong> {PREP}</p>
      <div className="row">
        <Button onClick={onAccount}>Randevularımı gör</Button>
        <Button kind="line" onClick={() => downloadIcs(a)}>Takvime ekle</Button>
      </div>
      <button type="button" className="text-btn" onClick={onAgain}>Bir randevu daha al</button>
    </div>
  );
}

