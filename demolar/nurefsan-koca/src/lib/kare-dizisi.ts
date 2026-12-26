/**
 * Canvas görüntü dizisi oynatıcısı. Bağımlılığı yoktur; ilerlemeyi (0..1) dışarıdan alır.
 * Sıkıştırılmış kareler (Blob) bellekte durur, çözülmüş kareler (ImageBitmap) yalnızca
 * oynatma başlığının çevresindeki pencerede tutulur. Bellek = genişlik × yükseklik × 4 × pencere.
 */
export interface KareDizisiSecenek {
  canvas: HTMLCanvasElement;
  adet: number;
  url(i: number): string;
  /** Aynı anda çözülmüş tutulacak en çok kare. */
  pencere?: number;
  /** Aynı anda en çok kaç indirme. */
  hat?: number;
  /** Cihaz piksel oranı tavanı. */
  dprTavan?: number;
  /** Tuvalin piksel genişliği tavanı (kare genişliği). */
  enCok?: number;
  sigdir?: "contain" | "cover";
  /** İlk kare çizildiğinde: altındaki <img> gizlenebilir. */
  hazir?(): void;
}

export class KareDizisi {
  private blob: (Blob | undefined)[];
  private bmp = new Map<number, ImageBitmap>();
  private cozuluyor = new Set<number>();
  private hedef = 0;
  private yon = 1;
  private cizilen = -1;
  private raf = 0;
  private iptal = new AbortController();
  private ctx: CanvasRenderingContext2D;
  private ro: ResizeObserver;
  private basladi = false;
  private o: Required<KareDizisiSecenek>;

  constructor(o: KareDizisiSecenek) {
    this.o = { pencere: 12, hat: 4, dprTavan: 2, enCok: Infinity, sigdir: "contain", hazir: () => {}, ...o };
    this.blob = new Array(o.adet);
    this.ctx = o.canvas.getContext("2d")!;
    this.ro = new ResizeObserver(() => this.boyutla());
    this.ro.observe(o.canvas);
    this.boyutla();
  }

  /** İndirmeyi başlatır. Sahne görünmeden az önce (IntersectionObserver) çağrılır. */
  async yukle() {
    if (this.basladi) return;
    this.basladi = true;
    const sira = KareDizisi.siralama(this.o.adet);
    const isci = async () => {
      for (let i = sira.shift(); i !== undefined; i = sira.shift()) {
        try {
          const r = await fetch(this.o.url(i), { signal: this.iptal.signal });
          if (!r.ok) continue; // eksik kare: en yakın komşusu çizilir
          this.blob[i] = await r.blob();
          this.iste();
        } catch {
          if (this.iptal.signal.aborted) return;
        }
      }
    };
    await Promise.all(Array.from({ length: this.o.hat }, isci));
  }

  /** 0..1 ilerleme. ScrollTrigger onUpdate veya kendi kaydırma hesabı çağırır. */
  git(p: number) {
    const i = Math.round(Math.min(1, Math.max(0, p)) * (this.o.adet - 1));
    if (i === this.hedef && this.cizilen === i) return;
    if (i !== this.hedef) this.yon = i > this.hedef ? 1 : -1;
    this.hedef = i;
    this.iste();
  }

  /** Yalnızca sınama ve denetim için. */
  durum() {
    return { hedef: this.hedef, cizilen: this.cizilen, cozulmus: this.bmp.size, inen: this.blob.filter(Boolean).length };
  }

  yokEt() {
    this.iptal.abort();
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    this.raf = -1;
    this.bmp.forEach((b) => b.close());
    this.bmp.clear();
    this.blob = [];
    this.o.canvas.width = this.o.canvas.height = 0;
  }

  /** Kaba→ince sıra: 0, son, sonra 8'er, 4'er, 2'şer… Birkaç kareyle bile sahne oynar. */
  static siralama(n: number) {
    const s = new Set<number>([0, n - 1]);
    for (let adim = 8; adim >= 1; adim = adim >> 1) for (let i = 0; i < n; i += adim) s.add(i);
    return [...s].filter((i) => i >= 0);
  }

  private iste() {
    if (this.raf === 0) this.raf = requestAnimationFrame(() => { this.raf = 0; this.ciz(); });
  }

  private ciz() {
    const { pencere, adet } = this.o;
    // Pencere, gidilen yönde ileri kaydırılır: 1/3 geride, 2/3 önde.
    const geri = Math.floor(pencere / 3);
    const uygun: number[] = [];
    for (let k = 0; uygun.length < pencere && k < adet; k++)
      for (const i of k ? [this.hedef + this.yon * k, ...(k <= geri ? [this.hedef - this.yon * k] : [])] : [this.hedef])
        if (i >= 0 && i < adet && this.blob[i] && uygun.length < pencere) uygun.push(i);

    const tut = new Set(uygun);
    const yakin = this.enYakin();
    if (yakin >= 0) tut.add(yakin);
    for (const [i, b] of this.bmp) if (!tut.has(i)) { b.close(); this.bmp.delete(i); }
    for (const i of uygun) this.coz(i, tut);

    if (yakin >= 0 && yakin !== this.cizilen) {
      const b = this.bmp.get(yakin)!, c = this.o.canvas;
      const k = Math[this.o.sigdir === "cover" ? "max" : "min"](c.width / b.width, c.height / b.height);
      const w = Math.round(b.width * k), h = Math.round(b.height * k);
      this.ctx.clearRect(0, 0, c.width, c.height);
      this.ctx.drawImage(b, Math.round((c.width - w) / 2), Math.round((c.height - h) / 2), w, h);
      if (this.cizilen < 0) this.o.hazir();
      this.cizilen = yakin;
    }
  }

  private enYakin() {
    let en = -1, d = Infinity;
    for (const i of this.bmp.keys()) if (Math.abs(i - this.hedef) < d) { d = Math.abs(i - this.hedef); en = i; }
    return en;
  }

  private async coz(i: number, tut: Set<number>) {
    if (this.bmp.has(i) || this.cozuluyor.has(i)) return;
    this.cozuluyor.add(i);
    try {
      const b = await createImageBitmap(this.blob[i]!);
      // Çözülene kadar pencere kaymış olabilir: gereksizse hemen bırak.
      if (this.iptal.signal.aborted || (Math.abs(i - this.hedef) > this.o.pencere && !tut.has(this.hedef))) b.close();
      else { this.bmp.set(i, b); this.iste(); }
    } catch { this.blob[i] = undefined; } finally { this.cozuluyor.delete(i); }
  }

  private boyutla() {
    // Tuval, karenin kendisinden büyük olmasın: fazlası yalnızca çizim yükü
    const c = this.o.canvas, k = Math.min(this.o.dprTavan, devicePixelRatio || 1, this.o.enCok / (c.clientWidth || 1));
    const w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k);
    if (!w || !h || (c.width === w && c.height === h)) return;
    c.width = w; c.height = h; // boyut değişince canvas silinir
    this.cizilen = this.cizilen < 0 ? -1 : -2;
    this.iste();
  }
}
