/**
 * Krom için şeritli stüdyo: açık zemin, ufukta dar siyah bant, iki dikey yan bant.
 * Duraklar uretim/nlib.py studio() ile aynıdır; böylece canlı 3B tırnak, sitedeki render'larla aynı kromdur.
 * Yalnızca siyah kutu + beyaz panel denendi: metal krom değil siyah oje gibi okundu.
 */
import { BackSide, BoxGeometry, Color, DataTexture, LinearFilter, Mesh, MeshBasicMaterial, RGBAFormat, Scene, SphereGeometry } from "three";

const DURAK: [number, number][] = [[0, .55], [.22, .9], [.36, .1], [.47, .02], [.53, 1], [.66, .85], [.74, .18], [.8, .95], [1, 1]];

function serit(n = 256) {
  const v = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), k = Math.max(1, DURAK.findIndex(([p]) => p >= t));
    const [a, x] = DURAK[k - 1], [b, y] = DURAK[k], q = (t - a) / (b - a), s = q * q * (3 - 2 * q);
    v.fill(Math.round(255 * (x + (y - x) * s)), i * 4, i * 4 + 3); v[i * 4 + 3] = 255;
  }
  const d = new DataTexture(v, 1, n, RGBAFormat); // colorSpace verilmez: değerler zaten doğrusal ışık
  d.minFilter = d.magFilter = LinearFilter; d.needsUpdate = true;
  return d;
}

export function studyo(parlaklik = 1.5) {
  const s = new Scene();
  const kure = new Mesh(new SphereGeometry(20, 48, 96), new MeshBasicMaterial({ map: serit(), color: new Color().setScalar(parlaklik), side: BackSide }));
  kure.rotation.set(.35, 0, .3); // eğik ufuk: bant tırnağı çapraz keser
  s.add(kure);
  const bant = (x: number, z: number, en: number, i: number) => {
    const m = new Mesh(new BoxGeometry(en, 30, .1), new MeshBasicMaterial({ color: new Color().setScalar(i) }));
    m.position.set(x, 0, z); m.lookAt(0, 0, 0); s.add(m);
  };
  bant(-9, 6, 2.2, .02);  // solda siyah bayrak: kenarı çizer
  bant(-6, 9, 1.6, 4);    // hemen yanında parlak şerit: vurgu
  bant(10, 3, 3, .03);    // sağ kenarı beyaz zeminden ayırır
  return s;
}
