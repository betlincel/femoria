import { useEffect, useRef, useState, type FormEvent } from "react";
import { findUser, register, signIn, signInSample } from "../lib/store";
import { Button } from "./ui";

/** 5xxxxxxxxx (başındaki 0 / 90 atılmış) */
const clean = (s: string) => s.replace(/\D/g, "").replace(/^(90|0)(?=5)/, "").slice(0, 10);
const pretty = (d: string) => [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean).join(" ");

export function AuthDialog({ onClose, onDone }: { onClose(): void; onDone(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [code] = useState(() => String(1000 + Math.floor(Math.random() * 9000)));

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { ref.current?.querySelector<HTMLInputElement>("input")?.focus(); }, [step]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (step === "phone") {
      if (!/^5\d{9}$/.test(phone)) return setError("Numarayı 5 ile başlayan 10 hane olarak yaz.");
      return setStep("code");
    }
    if (step === "code") {
      if (typed !== code) return setError("Kod eşleşmedi. Aşağıdaki demo kodunu yaz.");
      if (!findUser(phone)) return setStep("name");
      signIn(phone);
      return onDone();
    }
    if (name.trim().length < 2) return setError("Randevunun kimin adına olduğunu yaz.");
    register(phone, name.trim());
    onDone();
  };

  return (
    <dialog ref={ref} className="auth" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()} aria-labelledby="auth-h">
      <form onSubmit={submit} noValidate>
        <button type="button" className="auth-x" aria-label="Kapat" onClick={() => ref.current?.close()}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>
        {step === "phone" && (
          <>
            <h2 id="auth-h">Telefonunla gir</h2>
            <p>Şifre yok. Randevuların bu numaraya bağlı hesabında durur.</p>
            <label className="field">
              <span>Cep telefonu</span>
              <span className="phone"><i>+90</i>
                <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="5xx xxx xx xx" value={pretty(phone)}
                  aria-invalid={!!error} onChange={(e) => { setPhone(clean(e.target.value)); setError(""); }} />
              </span>
            </label>
          </>
        )}
        {step === "code" && (
          <>
            <h2 id="auth-h">Kodu yaz</h2>
            <p>+90 {pretty(phone)} numarasına gelen 4 haneli kod.</p>
            <label className="field">
              <span>Kod</span>
              <input className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={typed}
                aria-invalid={!!error} onChange={(e) => { setTyped(e.target.value.replace(/\D/g, "")); setError(""); }} />
            </label>
            <p className="demo-note">Bu bir demo, SMS gönderilmiyor. Kodun: <button type="button" onClick={() => setTyped(code)}>{code}</button></p>
          </>
        )}
        {step === "name" && (
          <>
            <h2 id="auth-h">Tanışalım</h2>
            <p>İlk gelişin. Randevunu hangi isimle yazalım?</p>
            <label className="field">
              <span>Ad soyad</span>
              <input autoComplete="name" value={name} maxLength={60} aria-invalid={!!error} onChange={(e) => setName(e.target.value)} />
            </label>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <Button type="submit">{step === "phone" ? "Kod gönder" : step === "code" ? "Doğrula" : "Hesabımı aç"}</Button>
        {step === "phone" && (
          <button type="button" className="text-btn" onClick={() => { signInSample(); onDone(); }}>Örnek hesapla gez</button>
        )}
      </form>
    </dialog>
  );
}
