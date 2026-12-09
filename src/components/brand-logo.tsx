import { cn } from "@/lib/utils";

export type BrandLogoVariant = "mark" | "horizontal" | "stacked" | "mono";

/** Primal Directive brand tokens (approved winged PD synapse lockup). */
export const BRAND_COLORS = {
  ground: "#0B1524",
  structure: "#1B365D",
  accent: "#FF5A1F",
  highlight: "#F8FAFC",
} as const;

/**
 * Winged PD synapse emblem:
 * - bilaterally symmetrical layered wing feathers, navy-filled with orange
 *   truss pathways and diamond terminals
 * - angular "P" and "D" letterforms with clean counters
 * - a central vertical settlement needle with top, center, and bottom diamonds
 * - coarse synapse circuit traces (no micro-ticks, so nothing specks at
 *   small sizes)
 *
 * `simplified` drops the fine triangles/traces for favicon and tiny navbar
 * sizes. `mono` collapses to `currentColor` for one-color print.
 */
export function TrussMark({
  className,
  mono = false,
  simplified = false,
  label,
}: {
  className?: string;
  mono?: boolean;
  simplified?: boolean;
  label?: string;
}) {
  const structure = mono ? "currentColor" : BRAND_COLORS.structure;
  const accent = mono ? "currentColor" : BRAND_COLORS.accent;
  const hole = mono ? "none" : BRAND_COLORS.ground;
  const wingStroke = simplified ? 18 : 10;

  const wingTriangles = simplified ? null : (
    <>
      <polygon points="120,238 188,268 125,285" fill={accent} />
      <polygon points="200,282 262,308 210,322" fill={accent} />
      <polygon points="275,318 325,340 282,352" fill={accent} />
      <polygon points="165,378 220,392 170,404" fill={accent} />
      <polygon points="235,402 285,416 240,426" fill={accent} />
      <polygon points="210,472 265,474 215,486" fill={accent} />
      <polygon points="270,480 315,482 275,492" fill={accent} />
      <polygon points="300,428 310,440 300,452 290,440" fill={accent} />
    </>
  );

  const wing = (
    <g>
      <polygon points="80,205 335,320 335,385 80,270" fill={structure} stroke={accent} strokeWidth={wingStroke} />
      <polygon points="130,355 335,398 335,455 130,415" fill={structure} stroke={accent} strokeWidth={wingStroke} />
      <polygon points="180,460 335,458 335,510 180,488" fill={structure} stroke={accent} strokeWidth={wingStroke} />
      {wingTriangles}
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
      <g fill="none" stroke={accent} strokeWidth={simplified ? 18 : 10}>
        <path d="M308 332 L512 268 L716 332" />
        <path d="M332 378 L512 314 L692 378" />
        <path d="M300 662 L512 868 L724 662" />
        <path d="M338 632 L512 826 L686 632" />
      </g>
      {wing}
      <g transform="translate(1024,0) scale(-1,1)">{wing}</g>
      <path d="M308 322 H408 L472 388 V464 L408 522 H374 V655 H308 Z" fill={structure} stroke={accent} strokeWidth={simplified ? 20 : 12} />
      <path d="M374 394 H403 L425 417 V447 L403 469 H374 Z" fill={hole} stroke={accent} strokeWidth={simplified ? 12 : 7} />
      <path d="M554 322 H644 L732 402 V568 L644 655 H554 Z" fill={structure} stroke={accent} strokeWidth={simplified ? 20 : 12} />
      <path d="M620 397 H639 L680 434 V536 L639 575 H620 Z" fill={hole} stroke={accent} strokeWidth={simplified ? 12 : 7} />
      {simplified ? null : (
        <>
          <g fill="none" stroke={accent} strokeWidth="7">
            <path d="M400 565 V640 H470 V705" />
            <path d="M437 565 V612 H487" />
            <path d="M624 565 V640 H554 V705" />
            <path d="M587 565 V612 H537" />
          </g>
          <g fill={accent}>
            <circle cx="470" cy="705" r="10" />
            <circle cx="487" cy="612" r="8" />
            <circle cx="554" cy="705" r="10" />
            <circle cx="537" cy="612" r="8" />
          </g>
        </>
      )}
      <rect x="506" y="272" width="12" height="470" fill={accent} />
      <polygon points="512,165 542,258 526,330 498,330 482,258" fill={accent} />
      <polygon points="512,222 522,247 512,272 502,247" fill={hole} />
      <polygon points="512,466 544,502 512,538 480,502" fill={accent} />
      <polygon points="512,490 520,502 512,514 504,502" fill={hole} />
      <polygon points="512,860 542,760 526,692 498,692 482,760" fill={accent} />
      <polygon points="512,740 522,765 512,790 502,765" fill={hole} />
    </svg>
  );
}

/** Navy synapse trace accent used beside the staggered wordmark. */
function TraceAccent({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke={BRAND_COLORS.structure}
      strokeWidth="4"
    >
      <path d="M2 8 H70 V3 H96" />
      <circle cx="108" cy="3" r="4" fill={BRAND_COLORS.structure} stroke="none" />
      <path d="M2 12 H30" />
    </svg>
  );
}

/**
 * Primal Directive brand lockup, per the approved emblem + staggered
 * wordmark: "PRIMAL" over an indented "DIRECTIVE" in safety orange with
 * deep-navy trace accents. `horizontal` keeps a wide-tracked single line
 * for nav-height use.
 */
export function BrandLogo({
  variant = "mark",
  className,
}: {
  variant?: BrandLogoVariant;
  className?: string;
}) {
  if (variant === "mark") {
    return <TrussMark label="Primal Directive" className={className ?? "size-12 shrink-0"} />;
  }
  if (variant === "mono") {
    return (
      <TrussMark mono label="Primal Directive" className={className ?? "size-12 shrink-0"} />
    );
  }

  if (variant === "stacked") {
    return (
      <span
        role="img"
        aria-label="Primal Directive"
        className={cn("inline-flex flex-col items-center gap-4 text-center", className)}
      >
        <TrussMark className="size-24 shrink-0" />
        <span className="flex flex-col items-start gap-1.5 text-[#FF5A1F]">
          <span className="flex items-center gap-2">
            <span className="font-display text-[22px] leading-none font-extrabold tracking-[0.22em] whitespace-nowrap">
              PRIMAL
            </span>
            <TraceAccent className="h-3 w-16" />
          </span>
          <span className="flex items-center gap-2 self-end">
            <TraceAccent className="h-3 w-10 -scale-x-100" />
            <span className="font-display text-[22px] leading-none font-extrabold tracking-[0.22em] whitespace-nowrap">
              DIRECTIVE
            </span>
          </span>
        </span>
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label="Primal Directive"
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <TrussMark className="size-11 shrink-0" />
      <span className="flex flex-col gap-1.5">
        <span className="font-display text-[12px] leading-none font-extrabold tracking-[0.15em] whitespace-nowrap">
          PRIMAL DIRECTIVE
        </span>
        <span className="text-[8.5px] leading-none font-bold tracking-[0.32em] whitespace-nowrap text-[#FF5A1F]">
          ARTIST COMMAND CENTER
        </span>
      </span>
    </span>
  );
}

export default BrandLogo;
