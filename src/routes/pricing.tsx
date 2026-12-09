import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { billingAvailability, startCheckout } from "@/lib/billing";
import { PLAN_META, type OneTimePassPlan, type PaidPlan } from "@/lib/billing-policy";
import { BrandLogo } from "@/components/brand-logo";
import { shouldHideCheckout } from "@/lib/native";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({ component: Pricing });

/**
 * Pricing shows three primary cards: a one-time Audit Pass (Weekend /
 * Short-Run or Full Tour, selectable), Tour Manager & Venue Pro, and
 * Roster & Agency Command. Prices, show caps, and windows come from
 * `PLAN_META` so this page can never drift from billing. The Off-Season
 * Vault retention tier lives in the account flow, not here.
 */
const PASS_COPY: Record<
  OneTimePassPlan,
  { badge: string; metaLine: string; description: string; features: readonly string[] }
> = {
  weekend_pass: {
    badge: "One-Time Pass · No Subscription",
    metaLine: "Up to 5 shows · 21-day window",
    description:
      "For a single weekend or short run: settle every show on the bill before you load out.",
    features: [
      "8-Rule Show Settlement Leak Auditor (guarantee, versus & split-point math)",
      "Square Merch Item Sales CSV vs. venue soft/recorded-media cut reconciler",
      "Human-reviewed promoter reconciliation memo & band split receipt",
      "21-day window from purchase — no subscription, no auto-renew",
    ],
  },
  audit_pass: {
    badge: "One-Time Pass · No Subscription",
    metaLine: "Up to 20 shows · 60-day window",
    description:
      "For tour managers and self-managed working acts reconciling a full club tour run.",
    features: [
      "8-Rule Show Settlement Leak Auditor (guarantee, versus & split-point math)",
      "Square Merch Item Sales CSV vs. venue soft/recorded-media cut reconciler",
      "Human-reviewed promoter reconciliation memos & band split receipts",
      "10-state corridor detour-mile & fuel net-yield routing pass",
    ],
  },
};

const SUBSCRIPTION_COPY: readonly {
  id: Exclude<PaidPlan, OneTimePassPlan | "off_season_vault">;
  badge: string;
  description: string;
  features: readonly string[];
}[] = [
  {
    id: "tour_pro",
    badge: "Most Popular · Year-Round",
    description:
      "Continuous settlement protection, live merch POS, and corridor avails scouting for 40+ date/yr acts and 250–1,000 cap buyers.",
    features: [
      "Unlimited night-of-show Settlement Leak Audits & saved audit trail",
      "MPC Live Merch Table POS + Square CSV & cash ledger reconciliation",
      "Twice-weekly 10-state Corridor Avails & Stale-Hold Watchdog feed (/signals)",
      "Road Day Sheet Countdown HUD, Backstage Red Mode & approval-gated outreach",
    ],
  },
  {
    id: "roster_command",
    badge: "Agencies & Management",
    description:
      "For boutique booking agencies, artist managers, and regional promoters running multi-act touring calendars.",
    features: [
      "Everything in Tour Manager & Venue Pro across up to 10 represented touring acts",
      "Multi-run settlement variance roll-ups & advance deposit reconciliation",
      "Cross-roster 10-state dark-night & support-slot gap matching (250–1,000 cap)",
      "Priority onboarding & historical tour settlement audit review",
    ],
  },
];

const PASS_OPTIONS: readonly OneTimePassPlan[] = ["weekend_pass", "audit_pass"];

function formatPrice(plan: PaidPlan): string {
  return `$${PLAN_META[plan].unitAmountCents / 100}`;
}

function Pricing() {
  const [error, setError] = useState("");
  const [busyPlan, setBusyPlan] = useState<PaidPlan | null>(null);
  const [checkoutAvailable, setCheckoutAvailable] = useState<boolean | null>(null);
  const [nativeApp] = useState(() => shouldHideCheckout());
  const [passPlan, setPassPlan] = useState<OneTimePassPlan>("weekend_pass");
  const passMeta = PLAN_META[passPlan];
  const passCopy = PASS_COPY[passPlan];

  useEffect(() => {
    let active = true;
    billingAvailability()
      .then((state) => {
        if (active) setCheckoutAvailable(state.enabled);
      })
      .catch(() => {
        if (active) setCheckoutAvailable(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function checkout(plan: PaidPlan) {
    setBusyPlan(plan);
    setError("");
    try {
      const result = await startCheckout({ data: { plan } });
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in to choose your plan");
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 py-10">
      <Link to="/" aria-label="Primal Directive" className="inline-flex">
        <BrandLogo variant="horizontal" className="text-fg" />
      </Link>
      <div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Stop losing $300–$1,200 a night at the settlement table.
        </h1>
        <p className="mt-3 max-w-3xl text-muted">
          Deterministic show settlement auditing, Square merch-cut reconciliation, and 10-state
          deadhead-adjusted avails intelligence for working tour managers, independent venues, and
          boutique rosters. One caught deduction or filled routing gap pays for the entire tour.
        </p>
        <Link
          to="/check"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF5A1F] hover:underline"
        >
          Not ready to buy? Run the free settlement leak check →
        </Link>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-line p-4 text-sm">
          {error}
        </p>
      )}
      {checkoutAvailable === false && (
        <p className="rounded-xl border border-[#FF5A1F]/35 bg-[#FF5A1F]/10 p-4 text-sm text-soft">
          <span className="font-bold text-[#FF5A1F]">Friends beta:</span> checkout is not open
          yet, so every plan is free to explore right now. Nothing will be charged until Stripe
          billing is enabled.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="flex flex-col rounded-2xl border border-line bg-surface p-6">
          <span className="w-fit rounded-full border border-[#FF5A1F]/40 bg-[#FF5A1F]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffb088]">
            {passCopy.badge}
          </span>
          <div
            role="group"
            aria-label="Choose your one-time pass"
            className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg/60 p-1"
          >
            {PASS_OPTIONS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={passPlan === id}
                onClick={() => setPassPlan(id)}
                className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors ${
                  passPlan === id ? "bg-[#FF5A1F] text-white" : "text-muted hover:text-fg"
                }`}
              >
                {id === "weekend_pass" ? "Weekend · $49" : "Full Tour · $299"}
              </button>
            ))}
          </div>
          <h2 className="mt-3 text-xl font-bold text-fg">{passMeta.title}</h2>
          <p className="mt-3 tabular text-4xl font-bold text-fg">
            {formatPrice(passPlan)}{" "}
            <span className="text-sm font-normal text-muted">one-time USD</span>
          </p>
          <p className="mt-1 text-xs font-bold tracking-wide text-[#FF5A1F]">{passCopy.metaLine}</p>
          <p className="mt-3 text-sm text-muted">{passCopy.description}</p>
          <ul className="my-6 flex-1 space-y-2.5 text-sm text-soft">
            {passCopy.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#FF5A1F]" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Button
            disabled={busyPlan !== null || checkoutAvailable === false || nativeApp}
            onClick={() => void checkout(passPlan)}
          >
            {nativeApp
              ? "Manage passes on the web"
              : checkoutAvailable === false
              ? "Checkout opens soon"
              : busyPlan === passPlan
                ? "Opening Stripe…"
                : `Select ${passMeta.title}`}
          </Button>
        </section>
        {SUBSCRIPTION_COPY.map((plan) => {
          const meta = PLAN_META[plan.id];
          const featured = plan.id === "tour_pro";
          return (
            <section
              key={plan.id}
              className={`flex flex-col rounded-2xl border p-6 ${
                featured
                  ? "border-[#FF5A1F]/70 bg-[#0B1524]/95 shadow-card"
                  : "border-line bg-surface"
              }`}
            >
              <span className="w-fit rounded-full border border-[#FF5A1F]/40 bg-[#FF5A1F]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffb088]">
                {plan.badge}
              </span>
              <h2 className="mt-3 text-xl font-bold text-fg">{meta.title}</h2>
              <p className="mt-3 tabular text-4xl font-bold text-fg">
                {formatPrice(plan.id)}{" "}
                <span className="text-sm font-normal text-muted">/ month USD</span>
              </p>
              <p className="mt-3 text-sm text-muted">{plan.description}</p>
              <ul className="my-6 flex-1 space-y-2.5 text-sm text-soft">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#FF5A1F]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button
                disabled={busyPlan !== null || checkoutAvailable === false || nativeApp}
                onClick={() => void checkout(plan.id)}
              >
                {nativeApp
                  ? "Manage passes on the web"
                  : checkoutAvailable === false
                  ? "Checkout opens soon"
                  : busyPlan === plan.id
                    ? "Opening Stripe…"
                    : `Select ${meta.title}`}
              </Button>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        All settlement math, Square CSV reconciliations, and detour-mile scores run
        deterministically. External outreach, hold requests, and promoter reconciliation memos
        always require explicit human review and approval.
      </p>
      <div className="flex flex-wrap gap-5 text-sm text-accent">
        <Link to="/">Sign in / create account</Link>
        <Link to="/account">Manage your account</Link>
        <Link to="/help">Help</Link>
        <Link to="/legal">Privacy &amp; service information</Link>
      </div>
    </div>
  );
}
