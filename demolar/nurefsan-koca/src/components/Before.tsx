import hand from "../assets/sahne-el.webp";
import bottle from "../assets/sahne-sise.webp";
import blob from "../assets/krom-b.webp";
import word from "../assets/yazi.webp";

export const Before = () => (
  <section className="before">
    <div className="before-text">
      <h2>Gelmeden önce</h2>
      <ul>
        <li>Beğendiğin bir tasarımın fotoğrafı varsa yanında getir.</li>
        <li>Eski kalıcı ojen varsa randevu notuna yaz, çıkarma süresini ona göre ayıralım.</li>
        <li>O gün el kremi sürme, oje çıplak ve kuru tırnağa daha iyi tutunur.</li>
      </ul>
    </div>
    <div className="before-art" aria-hidden="true">
      <img src={hand} alt="" loading="lazy" />
      <img src={bottle} alt="" loading="lazy" />
      <img src={blob} alt="" loading="lazy" />
    </div>
    <img className="before-word" src={word} alt="" aria-hidden="true" loading="lazy" />
  </section>
);
