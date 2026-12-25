/** Bir pudra gözüne dokununca kalkan toz. Yalnızca kullanıcı etkileşiminde çalışır. */
const TINT: Record<string, string[]> = {
  plenty: ["#b3123b", "#d02a55", "#8a0f2f"],
  some: ["#e2647e", "#f08aa0", "#c94862"],
  few: ["#f0a39f", "#f7c3bd", "#e08a88"],
};
export function puff(el: HTMLElement, level: string, count = 26) {
  const tint = TINT[level];
  if (!tint || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = el.getBoundingClientRect();
  const size = r.width * 3.2;
  const dpr = Math.min(2, devicePixelRatio);
  const c = document.createElement("canvas");
  c.className = "dust";
  c.width = c.height = size * dpr;
  Object.assign(c.style, {
    width: `${size}px`, height: `${size}px`,
    left: `${r.left + r.width / 2 - size / 2 + scrollX}px`, top: `${r.top + r.height / 2 - size / 2 + scrollY}px`,
  });
  document.body.append(c);
  const g = c.getContext("2d")!;
  g.scale(dpr, dpr);
  const bits = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * r.width * 1.1;
    return {
      x: size / 2 + Math.cos(a) * r.width * 0.32, y: size / 2 + Math.sin(a) * r.width * 0.32,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - r.width * 0.35, r: 0.5 + Math.random() ** 3 * 3.2, c: tint[(Math.random() * 3) | 0],
    };
  });
  const t0 = performance.now(), LIFE = 750;
  let last = t0;
  const tick = (t: number) => {
    const k = (t - t0) / LIFE, dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (k >= 1) return c.remove();
    g.clearRect(0, 0, size, size);
    for (const b of bits) {
      b.vx *= 1 - 3.4 * dt; b.vy = b.vy * (1 - 3.4 * dt) + r.width * 1.4 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      g.globalAlpha = (1 - k) ** 1.4 * 0.85;
      g.fillStyle = b.c;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
