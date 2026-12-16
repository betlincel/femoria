// Çevrimdışı sayfası (offline.html): bağlantı gelince ya da düğmeye basınca ana sayfaya döner.
const home = () => { location.href = "./"; };
document.getElementById("retry")?.addEventListener("click", home);
window.addEventListener("online", home);
