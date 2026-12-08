import { cn } from "@/lib/utils";

export type BrandLogoVariant = "mark" | "horizontal" | "stacked" | "mono" | "apkallu";

/**
 * Primal Directive brand mark — "Deadhead Cut / Corridor Lock":
 * aligned corridor rails, a decisive burnt-orange cut, and a diamond anchor
 * locking the two together. Deep Navy #0A1628 / Burnt Orange #EA580C.
 *
 * `tone` picks the structural color for the surface behind the logo:
 * "light" (navy on light surfaces, e.g. print), "dark" (near-white on dark
 * surfaces), or omitted to inherit `currentColor` from the caller.
 * The mono variant renders the whole mark in that single structural color.
 */
export function BrandLogo({
  variant = "mark",
  className,
  tone,
}: {
  variant?: BrandLogoVariant;
  className?: string;
  tone?: "light" | "dark";
}) {
  const structure = tone === "light" ? "#0A1628" : tone === "dark" ? "#F5F7F9" : "currentColor";
  const mono = variant === "mono";
  const cut = mono ? structure : "#EA580C";
  const bolt = mono ? undefined : tone === "light" ? "#FFFFFF" : "#0A1628";

  // Winged P-D Apkallu: fixed three-color mark (navy/orange/green, zero white)
  // so it reads identically on light and dark surfaces.
  if (variant === "apkallu") {
    return (
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label="Primal Directive"
        className={className ?? "size-10 shrink-0"}
      >
        <polygon points="4,20 25,28 25,31 4,25" fill="#16A34A" />
        <polygon points="3,28 25,32 25,35 3,33" fill="#0A1628" />
        <polygon points="6,35 25,36 25,39 6,41" fill="#EA580C" />
        <polygon points="60,20 39,28 39,31 60,25" fill="#16A34A" />
        <polygon points="61,28 39,32 39,35 61,33" fill="#0A1628" />
        <polygon points="58,35 39,36 39,39 58,41" fill="#EA580C" />
        <polygon points="32,4 37,13 27,13" fill="#0A1628" />
        <path
          d="M27 16 H31 a11 16 0 0 1 0 32 H27"
          fill="none"
          stroke="#16A34A"
          strokeWidth="3.5"
        />
        <path d="M27 16 V48" fill="none" stroke="#EA580C" strokeWidth="3.5" />
        <path
          d="M27 16 H34 a7 7 0 0 1 0 14 H27"
          fill="none"
          stroke="#EA580C"
          strokeWidth="3.5"
        />
        <circle cx="33.5" cy="23" r="1.8" fill="#0A1628" />
      </svg>
    );
  }

  const mark = (decorative: boolean, decorativeClassName = "size-9 shrink-0") => (
    <svg
      viewBox="0 0 64 64"
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Primal Directive"}
      className={decorative ? decorativeClassName : (className ?? "size-10 shrink-0")}
    >
      <rect x="4" y="16" width="28" height="8" fill={structure} />
      <rect x="4" y="40" width="28" height="8" fill={structure} />
      <rect x="50" y="16" width="10" height="8" fill={structure} />
      <rect x="50" y="40" width="10" height="8" fill={structure} />
      <polygon points="38,4 49,4 43,60 32,60" fill={cut} />
      <polygon points="40.5,23 49.5,32 40.5,41 32.5,32" fill={structure} />
      {bolt ? <circle cx="40.5" cy="32" r="3.2" fill={bolt} /> : null}
    </svg>
  );

  if (variant === "mark" || mono) return mark(false);

  const stackedTitle = variant === "stacked";
  const wordmark = (
    <>
      <span
        className={cn(
          "font-display leading-none font-extrabold whitespace-nowrap",
          stackedTitle ? "text-base tracking-[0.18em]" : "text-xs tracking-[0.12em]",
        )}
      >
        PRIMAL DIRECTIVE
      </span>
      <span
        className={cn(
          "leading-none font-bold tracking-[0.28em] whitespace-nowrap",
          stackedTitle ? "text-[10px]" : "text-[8.5px]",
          !mono && "text-[#EA580C]",
        )}
      >
        ARTIST COMMAND CENTER
      </span>
    </>
  );

  if (variant === "stacked") {
    return (
      <span
        role="img"
        aria-label="Primal Directive"
        className={cn("inline-flex flex-col items-center gap-3 text-center", className)}
        style={tone ? { color: structure } : undefined}
      >
        {mark(true, "size-14 shrink-0")}
        <span className="flex flex-col items-center gap-1.5">{wordmark}</span>
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label="Primal Directive"
      className={cn("inline-flex items-center gap-2.5", className)}
      style={tone ? { color: structure } : undefined}
    >
      {mark(true)}
      <span className="flex flex-col gap-1.5">{wordmark}</span>
    </span>
  );
}

export default BrandLogo;
