import { useEffect, useState } from "react";
import { currentUser, useStore } from "../lib/store";
import { salonStatus } from "../lib/availability";
import { hhmm, now, weekdayName } from "../lib/time";
import { Button } from "./ui";

export function statusText() {
  const s = salonStatus();
  if (s.open) return `Şu an açık, kapanış ${hhmm(s.until)}`;
  return `Şu an kapalı, açılış ${s.day === now().day ? "bugün" : weekdayName(s.day).toLocaleLowerCase("tr")} ${hhmm(s.at)}`;
}

export function Header({ solid, onBook, onAccount, onSignIn }: { solid: boolean; onBook(): void; onAccount(): void; onSignIn(): void }) {
  const user = currentUser(useStore());
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 40);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`top ${solid || scrolled ? "is-solid" : ""}`}>
      <nav aria-label="Ana menü">
        <a href="#isler">İşler</a>
        <a href="#tasarimlar">Tasarımlar</a>
        <a href="#randevu">Randevu</a>
        <a href="#iletisim">Saatler ve adres</a>
      </nav>
      <a className="brand" href="#ust">nurefşan koca</a>
      <div className="top-end">
        <button type="button" className="account-link" onClick={user ? onAccount : onSignIn}>
          {user ? <><i aria-hidden="true">{user.name.charAt(0)}</i>Hesabım</> : "Giriş yap"}
        </button>
        <Button className="top-book" onClick={onBook}>Randevu al</Button>
      </div>
    </header>
  );
}
