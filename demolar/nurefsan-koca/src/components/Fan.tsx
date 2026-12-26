import { WORKS, type DesignId } from "../config";

const files = import.meta.glob<string>("../assets/[tw]-*.webp", { eager: true, import: "default", query: "?url" });
const isWork = (id: DesignId) => WORKS.some((w) => w.id === id);
/** Tasarımın görseli: salonun işiyse fotoğraf, değilse 3B tırnak. */
export const nail = (id: DesignId, v = 0) => files[`../assets/${isWork(id) ? "w" : "t"}-${id}${v}.webp`];

export const Thumb = ({ id }: { id: DesignId }) => <img className={isWork(id) ? "is-photo" : undefined} src={nail(id)} alt="" />;

/** Bir tasarımın üç görsellik yelpazesi; üstüne gelince açılır. */
export const Fan = ({ id, className = "" }: { id: DesignId; className?: string }) => (
  <span className={`fan ${isWork(id) ? "fan-photo" : ""} ${className}`} aria-hidden="true">
    <img src={nail(id, 1)} alt="" loading="lazy" draggable={false} />
    <img src={nail(id, 2)} alt="" loading="lazy" draggable={false} />
    <img src={nail(id, 0)} alt="" loading="lazy" draggable={false} />
  </span>
);
