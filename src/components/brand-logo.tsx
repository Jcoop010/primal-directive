import { cn } from "@/lib/utils";

export type BrandLogoVariant = "mark" | "horizontal" | "stacked" | "mono";

/** Primal Directive brand tokens (finalized winged PD truss identity). */
export const BRAND_COLORS = {
  ground: "#0A0C10",
  structure: "#1B365D",
  accent: "#FF5A1F",
  highlight: "#F8FAFC",
} as const;

/**
 * Winged PD truss sigil:
 * - bilaterally symmetrical wing trusses with alternating navy/accent triangles
 * - a "P" and "D" structural letterform flanking the center
 * - a central vertical settlement needle with top, center, and bottom diamond
 *   terminals
 *
 * `mono` collapses the mark to `currentColor` for one-color print and favicons;
 * otherwise the exact brand palette is used.
 */
export function TrussMark({
  className,
  mono = false,
  label,
}: {
  className?: string;
  mono?: boolean;
  label?: string;
}) {
  const structure = mono ? "currentColor" : BRAND_COLORS.structure;
  const accent = mono ? "currentColor" : BRAND_COLORS.accent;
  const highlight = mono ? "currentColor" : BRAND_COLORS.highlight;
  return (
    <svg
      viewBox="0 0 64 64"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
    >
      {/* Mirrored wing trusses */}
      <polygon points="2,14 17,22 2,30" fill={structure} />
      <polygon points="2,30 17,22 17,38" fill={accent} />
      <polygon points="2,34 17,42 2,50" fill={structure} />
      <polygon points="62,14 47,22 62,30" fill={structure} />
      <polygon points="62,30 47,22 47,38" fill={accent} />
      <polygon points="62,34 47,42 62,50" fill={structure} />
      {/* Crisp structural edges */}
      <g fill="none" stroke={highlight} strokeWidth="0.75">
        <path d="M2 14 L17 22 L2 30" />
        <path d="M2 34 L17 42 L2 50" />
        <path d="M62 14 L47 22 L62 30" />
        <path d="M62 34 L47 42 L62 50" />
      </g>
      {/* P and D structural letterforms */}
      <path d="M19 18 H25 A4 4 0 0 1 25 26 H22 V46 H19 Z" fill={structure} />
      <path d="M35 18 A10 14 0 0 1 35 46 Z" fill={structure} />
      {/* Settlement needle */}
      <rect x="31" y="10" width="2" height="44" fill={accent} />
      {/* Diamond terminals: top, center, bottom */}
      <polygon points="32,2 36,7 32,12 28,7" fill={accent} />
      <polygon points="32,26 37,32 32,38 27,32" fill={accent} />
      <polygon points="32,52 36,57 32,62 28,57" fill={accent} />
      {mono ? null : <polygon points="32,29 34.5,32 32,35 29.5,32" fill={highlight} />}
    </svg>
  );
}

/**
 * Primal Directive brand lockup. `variant` picks the mark alone, a horizontal
 * lockup, a stacked lockup, or a one-color mark. The wordmark is wide-tracked
 * per the brand treatment and inherits the surrounding text color.
 */
export function BrandLogo({
  variant = "mark",
  className,
}: {
  variant?: BrandLogoVariant;
  className?: string;
}) {
  if (variant === "mark") {
    return <TrussMark label="Primal Directive" className={className ?? "size-10 shrink-0"} />;
  }
  if (variant === "mono") {
    return (
      <TrussMark
        mono
        label="Primal Directive"
        className={className ?? "size-10 shrink-0"}
      />
    );
  }

  const stacked = variant === "stacked";
  const wordmark = (
    <>
      <span
        className={cn(
          "font-display leading-none font-extrabold whitespace-nowrap",
          stacked ? "text-base tracking-[0.24em]" : "text-xs tracking-[0.2em]",
        )}
      >
        PRIMAL DIRECTIVE
      </span>
      <span
        className={cn(
          "leading-none font-bold tracking-[0.32em] whitespace-nowrap text-[#FF5A1F]",
          stacked ? "text-[10px]" : "text-[8.5px]",
        )}
      >
        ARTIST COMMAND CENTER
      </span>
    </>
  );

  if (stacked) {
    return (
      <span
        role="img"
        aria-label="Primal Directive"
        className={cn("inline-flex flex-col items-center gap-3 text-center", className)}
      >
        <TrussMark className="size-14 shrink-0" />
        <span className="flex flex-col items-center gap-1.5">{wordmark}</span>
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label="Primal Directive"
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <TrussMark className="size-9 shrink-0" />
      <span className="flex flex-col gap-1.5">{wordmark}</span>
    </span>
  );
}

export default BrandLogo;
