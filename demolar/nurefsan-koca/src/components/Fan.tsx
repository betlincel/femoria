import type { DesignId } from "../config";

const files = import.meta.glob<string>("../assets/t-*.webp", { eager: true, import: "default", query: "?url" });
export const nail = (id: DesignId, v = 0) => files[`../assets/t-${id}${v}.webp`];

/** Bir tasarımın üç tırnaklık yelpazesi; üstüne gelince açılır. */
export const Fan = ({ id, className = "" }: { id: DesignId; className?: string }) => (
  <span className={`fan ${className}`} aria-hidden="true">
    <img src={nail(id, 1)} alt="" loading="lazy" draggable={false} />
    <img src={nail(id, 2)} alt="" loading="lazy" draggable={false} />
    <img src={nail(id, 0)} alt="" loading="lazy" draggable={false} />
  </span>
);
