import { SALON, WORKS } from "../config";
import { igHref } from "../lib/links";
import { duration, money } from "../lib/time";
import type { Draft } from "../App";
import { nail } from "./Fan";
import { Button } from "./ui";

/** Salonun kendi yaptığı tırnaklar. Her fotoğraf Instagram'daki paylaşımına gider. */
export const Works = ({ onBook }: { onBook(p: Partial<Draft>): void }) => (
  <section className="works" id="isler">
    <div className="works-head">
      <h2>Nurefşan’ın işleri</h2>
      <p>Hepsi salonda yapıldı. Beğendiğini seç, aynısı için saat al. Daha fazlası <a href={igHref} target="_blank" rel="noreferrer">@{SALON.instagram}</a> hesabında.</p>
    </div>
    <ul>
      {WORKS.map((w) => (
        <li key={w.id}>
          <div className="shots">
            {w.posts.map((post, v) => (
              <a key={post} href={`${igHref}${post}/`} target="_blank" rel="noreferrer" aria-label={`${w.name}, ${v + 1}. fotoğraf, Instagram'da aç`}>
                <img src={nail(w.id, v)} alt="" loading="lazy" />
              </a>
            ))}
          </div>
          <h3>{w.name}</h3>
          <p>{w.line}</p>
          <div className="works-foot">
            <span><b>{money(w.price)}</b>{duration(w.minutes)}</span>
            <Button aria-label={`${w.name} için saat seç`} onClick={() => onBook({ treatmentId: w.id })}>Saat seç</Button>
          </div>
        </li>
      ))}
    </ul>
  </section>
);
