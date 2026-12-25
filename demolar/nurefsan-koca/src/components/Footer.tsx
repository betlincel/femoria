import { SALON } from "../config";
import { igHref } from "../lib/links";

export const Footer = () => (
  <footer className="foot">
    <p className="foot-name">{SALON.name}</p>
    <div>
      <p><strong>Bu sayfa bir tasarım önerisidir.</strong> Hizmet, fiyat, saat, doluluk ve iletişim bilgileri örnektir; aldığın randevu yalnızca bu tarayıcıda saklanır.</p>
      <p><a href={igHref} target="_blank" rel="noreferrer">Instagram</a><a href="#randevu">Randevu al</a><a href="#ust">Başa dön</a></p>
    </div>
  </footer>
);
