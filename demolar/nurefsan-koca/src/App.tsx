import { useCallback, useEffect, useState } from "react";
import { DESIGNS } from "./config";
import type { Day } from "./lib/time";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { Works } from "./components/Works";
import { Designs } from "./components/Designs";
import { Before } from "./components/Before";
import { Booking } from "./components/Booking";
import { Visit } from "./components/Visit";
import { Footer } from "./components/Footer";
import { Account } from "./components/Account";
import { AuthDialog } from "./components/AuthDialog";

export interface Draft { treatmentId: string; day: Day | null; time: number | null; moveId: string | null }
const START: Draft = { treatmentId: DESIGNS[0].id, day: null, time: null, moveId: null };

const isAccount = () => location.hash.startsWith("#/hesabim");
export const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView();

export function App() {
  const [account, setAccount] = useState(isAccount);
  const [draft, setDraft] = useState<Draft>(START);
  /** Giriş penceresi açıksa, giriş sonrası çalışacak iş. */
  const [auth, setAuth] = useState<{ then?: () => void } | null>(null);

  useEffect(() => {
    const on = () => {
      const next = isAccount();
      setAccount((prev) => {
        if (prev !== next) requestAnimationFrame(() => (next ? scrollTo({ top: 0, behavior: "instant" }) : scrollToId(location.hash.slice(1))));
        return next;
      });
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);

  const goBook = useCallback((patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, day: null, time: null, moveId: null, ...patch }));
    if (isAccount()) location.hash = "#randevu";
    else scrollToId("randevu");
  }, []);
  const openAccount = useCallback(() => { location.hash = "#/hesabim"; }, []);
  const askAuth = useCallback((then?: () => void) => setAuth({ then }), []);

  return (
    <>
      <a className="skip" href="#randevu">Randevuya geç</a>
      <Header solid={account} onBook={() => goBook({})} onAccount={openAccount} onSignIn={() => askAuth(openAccount)} />
      {account ? (
        <Account onBook={goBook} onSignIn={() => askAuth()} />
      ) : (
        <main>
          <Hero onBook={goBook} />
          <Works onBook={goBook} />
          <Designs onBook={goBook} />
          <Booking draft={draft} setDraft={setDraft} askAuth={askAuth} onAccount={openAccount} />
          <Before />
          <Visit />
        </main>
      )}
      <Footer />
      {auth && (
        <AuthDialog
          onClose={() => setAuth(null)}
          onDone={() => { const f = auth.then; setAuth(null); f?.(); }}
        />
      )}
    </>
  );
}
