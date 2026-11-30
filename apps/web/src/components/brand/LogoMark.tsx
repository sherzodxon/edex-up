import { BOOK, LOGO_VIEWBOX, SHIELD_BODY, SHIELD_OUTLINE, STAR } from "./paths";

type Props = {
  size?: number;
  /** "brand": white shield for green surfaces. "solid": green shield for light surfaces. */
  variant?: "brand" | "solid";
  className?: string;
  title?: string;
};

const COLORS = {
  brand: { shield: "#ffffff", glyph: "var(--color-brand-500)" },
  solid: { shield: "var(--color-brand-500)", glyph: "#ffffff" },
} as const;

export function LogoMark({ size = 48, variant = "solid", className, title = "EdEx Academy" }: Props) {
  const c = COLORS[variant];
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      width={size}
      height={(size * 426) / 360}
      className={className}
      role="img"
      aria-label={title}
    >
      <path d={SHIELD_OUTLINE} fill="none" stroke={c.shield} strokeWidth={6} />
      <path d={SHIELD_BODY} fill={c.shield} />
      <g fill={c.glyph} stroke={c.glyph} strokeWidth={8} strokeLinejoin="round">
        <path d={STAR} />
        <path d={BOOK} />
      </g>
    </svg>
  );
}
