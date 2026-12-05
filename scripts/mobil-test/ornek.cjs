// Örnek: node scripts/mobil-test/ornek.cjs [genişlik]  → ana sayfa, liste, ürün sayfası ekran görüntüleri
const { open } = require("./harness.cjs");
(async () => {
  const w = +process.argv[2] || 390;
  const t = await open({ width: w, loggedIn: true });
  for (const [r, n] of [["/", "vitrin"], ["/urunler", "urunler"], ["/urun/p1", "urun"], ["/sepet", "sepet"], ["/siparislerim", "siparislerim"], ["/favoriler", "favoriler"], ["/profil", "profil"], ["/mesajlar", "mesajlar"], ["/sat", "sat"]]) {
    await t.go(r); const f = await t.shot(n); console.log(n, "taşma:", await t.overflow(), f);
  }
  console.log("hatalar:", t.errors.slice(0, 5)); await t.close();
})();
