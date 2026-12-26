import { SALON } from "../config";
import { igHref } from "../lib/links";

export const Footer = () => (
  <footer className="foot">
    <p className="brand">nurefşan koca</p>
    <p><strong>Bu sayfa bir tasarım önerisidir.</strong> Tasarım, fiyat, saat, doluluk ve telefon bilgileri örnektir; aldığın randevu yalnızca bu tarayıcıda saklanır.</p>
    <p className="foot-links"><a href={igHref} target="_blank" rel="noreferrer">@{SALON.instagram}</a><a href="#randevu">Randevu al</a><a href="#ust">Başa dön</a></p>
  </footer>
);
