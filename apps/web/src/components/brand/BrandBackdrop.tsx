import type { CSSProperties } from "react";
import { BOOK, STAR } from "./paths";

/** The logo's book-and-star, scattered near the edges so it never sits behind content. */
const GLYPHS: { at: CSSProperties; size: number; rotate: number; opacity: number }[] = [
  { at: { left: "4%", top: "14%" }, size: 13, rotate: -12, opacity: 0.032 },
  { at: { right: "6%", top: "30%" }, size: 17, rotate: 10, opacity: 0.028 },
  { at: { left: "9%", bottom: "10%" }, size: 19, rotate: 8, opacity: 0.026 },
  { at: { right: "14%", bottom: "6%" }, size: 11, rotate: -16, opacity: 0.035 },
  { at: { left: "44%", top: "4%" }, size: 8, rotate: 14, opacity: 0.028 },
];

/** Static, near-invisible brand geometry behind screens. */
export function BrandBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden">
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,var(--color-brand-50)_0%,transparent_60%)]" />
      <svg className="absolute inset-0 h-full w-full text-brand-700 opacity-[0.045]">
        <defs>
          <pattern id="edex-stars" width="96" height="96" patternUnits="userSpaceOnUse">
            <path d={STAR} fill="currentColor" transform="translate(32 33) scale(0.1) translate(-320 -268)" />
            <path d={STAR} fill="currentColor" transform="translate(80 81) scale(0.06) translate(-320 -268)" />
          </pattern>
          <radialGradient id="edex-fade" cx="50%" cy="45%" r="65%">
            <stop offset="35%" stopColor="#fff" stopOpacity="0" />
            <stop offset="100%" stopColor="#fff" stopOpacity="1" />
          </radialGradient>
          <mask id="edex-mask">
            <rect width="100%" height="100%" fill="url(#edex-fade)" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="url(#edex-stars)" mask="url(#edex-mask)" />
      </svg>
      {GLYPHS.map((g, i) => (
        <svg
          key={i}
          viewBox="205 196 230 230"
          className="absolute text-brand-700"
          style={{ ...g.at, width: `${g.size}vmin`, height: `${g.size}vmin`, transform: `rotate(${g.rotate}deg)`, opacity: g.opacity }}
        >
          <g fill="currentColor" stroke="currentColor" strokeWidth={8} strokeLinejoin="round">
            <path d={STAR} />
            <path d={BOOK} />
          </g>
        </svg>
      ))}
    </div>
  );
}
