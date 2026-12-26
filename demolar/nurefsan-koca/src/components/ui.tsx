import type { AnchorHTMLAttributes, ButtonHTMLAttributes, PointerEvent } from "react";

/** Düğme dolgusu imlecin girdiği noktadan oje gibi yayılır. */
const origin = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
};
type Kind = "solid" | "line";
export const Button = ({ kind = "solid", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind }) => (
  <button type="button" {...p} className={`btn btn-${kind} ${className}`} onPointerEnter={origin}><span>{p.children}</span></button>
);
export const LinkButton = ({ kind = "solid", className = "", ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { kind?: Kind }) => (
  <a {...p} className={`btn btn-${kind} ${className}`} onPointerEnter={origin}><span>{p.children}</span></a>
);
export const Arrow = ({ left }: { left?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={left ? { transform: "scaleX(-1)" } : undefined}>
    <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
