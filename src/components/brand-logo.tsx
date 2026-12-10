import { cn } from "@/lib/utils";

export type BrandLogoVariant = "mark" | "horizontal" | "stacked" | "mono";

/**
 * Primal Directive brand lockup, rendered from the approved high-resolution
 * artwork exports in `public/brand/` (never a hand-drawn approximation).
 *
 * - `stacked`: full crest + wordmark lockup for auth and invite cards.
 * - `horizontal`: crest plus a crisp, normally-tracked wordmark for the
 *   sidebar and mobile header.
 * - `mark` / `mono`: the icon-only winged PD crest.
 */
export function BrandLogo({
  variant = "mark",
  className,
}: {
  variant?: BrandLogoVariant;
  className?: string;
}) {
  if (variant === "stacked") {
    return (
      <img
        src="/brand/logo-lockup.png"
        alt="Primal Directive"
        width={288}
        height={288}
        className={cn("mx-auto mb-4 block h-auto w-64 max-w-full sm:w-72", className)}
      />
    );
  }

  if (variant === "horizontal") {
    return (
      <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
        <img
          src="/brand/logo-mark.png"
          alt=""
          aria-hidden="true"
          width={44}
          height={44}
          className="size-11 shrink-0"
        />
        <span className="font-display text-sm leading-none font-extrabold tracking-tight whitespace-nowrap">
          PRIMAL DIRECTIVE
        </span>
      </span>
    );
  }

  return (
    <img
      src="/brand/logo-mark.png"
      alt="Primal Directive"
      width={44}
      height={44}
      className={cn("size-11 shrink-0", className)}
    />
  );
}

export default BrandLogo;
