import type { ButtonHTMLAttributes, AnchorHTMLAttributes, PointerEvent } from "react";

/** Düğme dolgusu imlecin girdiği noktadan pudra gibi yayılır. */
const origin = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
};
type Kind = "solid" | "line" | "light";
export const Button = ({ kind = "solid", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind }) => (
  <button type="button" {...p} className={`btn btn-${kind} ${className}`} onPointerEnter={origin}><span>{p.children}</span></button>
);
export const LinkButton = ({ kind = "solid", className = "", ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { kind?: Kind }) => (
  <a {...p} className={`btn btn-${kind} ${className}`} onPointerEnter={origin}><span>{p.children}</span></a>
);
