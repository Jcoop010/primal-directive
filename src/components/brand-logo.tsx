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
 * - bilaterally symmetrical layered wing feathers with orange truss triangles
 * - angular "P" and "D" structural letterforms outlined in crisp highlights
 * - a central vertical settlement needle with top, center, and bottom diamond
 *   terminals
 *
 * `mono` collapses the mark to `currentColor` for one-color print; otherwise
 * the exact brand palette is used.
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
  const hole = mono ? "none" : BRAND_COLORS.ground;

  const wing = (
    <g>
      <polygon points="85,235 335,322 335,388 85,265" fill={structure} stroke={highlight} strokeWidth="10" />
      <path d="M105 288 L335 352" stroke={highlight} strokeWidth="7" fill="none" />
      <polygon points="130,378 335,398 335,452 130,408" fill={structure} stroke={highlight} strokeWidth="10" />
      <path d="M150 412 L335 428" stroke={highlight} strokeWidth="6" fill="none" />
      <polygon points="180,460 335,455 335,505 180,485" fill={structure} stroke={highlight} strokeWidth="10" />
      <polygon points="125,262 190,282 130,300" fill={accent} />
      <polygon points="205,292 262,312 210,326" fill={accent} />
      <polygon points="275,320 325,338 280,348" fill={accent} />
      <polygon points="160,392 215,402 165,414" fill={accent} />
      <polygon points="230,410 280,420 235,430" fill={accent} />
      <polygon points="205,468 260,470 210,482" fill={accent} />
    </g>
  );

  return (
    <svg
      viewBox="0 0 1024 1024"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
    >
      {/* shield rules behind the crest */}
      <g fill="none" stroke={highlight} strokeWidth="9">
        <path d="M300 330 L512 268 L724 330" />
        <path d="M320 366 L512 306 L704 366" />
        <path d="M296 660 L512 862 L728 660" />
        <path d="M336 630 L512 818 L688 630" />
      </g>
      {/* mirrored wings */}
      {wing}
      <g transform="translate(1024,0) scale(-1,1)">{wing}</g>
      {/* P */}
      <path
        d="M300 320 H400 L465 385 V460 L400 520 H365 V650 H300 Z"
        fill={structure}
        stroke={highlight}
        strokeWidth="14"
      />
      <path d="M365 385 H392 L415 410 V440 L392 465 H365 Z" fill={hole} />
      {/* D */}
      <path
        d="M550 320 H640 L730 400 V570 L640 650 H550 Z"
        fill={structure}
        stroke={highlight}
        strokeWidth="14"
      />
      <path d="M615 390 H632 L675 430 V540 L632 580 H615 Z" fill={hole} />
      {/* settlement needle */}
      <rect x="504" y="270" width="10" height="480" fill={accent} />
      <polygon points="512,168 542,260 526,330 498,330 482,260" fill={accent} />
      <polygon points="512,225 522,250 512,275 502,250" fill={hole} />
      <polygon points="512,462 544,498 512,534 480,498" fill={accent} />
      <polygon points="512,488 520,498 512,508 504,498" fill={hole} />
      <polygon points="512,852 542,760 526,690 498,690 482,760" fill={accent} />
      <polygon points="512,735 522,760 512,785 502,760" fill={hole} />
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
      <TrussMark mono label="Primal Directive" className={className ?? "size-10 shrink-0"} />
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
