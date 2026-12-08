import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { startCheckout } from "@/lib/billing";
import type { PaidPlan } from "@/lib/billing-policy";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({ component: Pricing });

const PLANS: readonly {
  id: PaidPlan;
  badge: string;
  title: string;
  price: number;
  cadence: string;
  description: string;
  features: readonly string[];
}[] = [
  {
    id: "audit_pass",
    badge: "One-Time Run Wedge",
    title: "Tour Audit Pass",
    price: 299,
    cadence: "one-time / tour run",
    description:
      "For tour managers and self-managed working acts reconciling a 6–20 date club tour.",
    features: [
      "8-Rule Show Settlement Leak Auditor (guarantee, versus & split-point math)",
      "Square Merch Item Sales CSV vs. venue soft/recorded-media cut reconciler",
      "Human-reviewed promoter reconciliation memos & band split receipts",
      "10-state corridor detour-mile & fuel net-yield routing pass",
    ],
  },
  {
    id: "tour_pro",
    badge: "Most Popular · Year-Round",
    title: "Tour Manager Pro",
    price: 199,
    cadence: "/ month USD",
    description:
      "Continuous settlement protection, live merch POS, and corridor avails scouting for 40+ date/yr acts and 250–1,000 cap buyers.",
    features: [
      "Unlimited night-of-show Settlement Leak Audits & saved Neon audit trail",
      "MPC Live Merch Table POS + Square CSV & cash ledger reconciliation",
      "Twice-weekly 10-state Corridor Avails & Stale-Hold Watchdog feed (/signals)",
      "Road Day Sheet Countdown HUD, Backstage Red Mode & approval-gated outreach",
    ],
  },
  {
    id: "roster_command",
    badge: "Agencies & Management",
    title: "Roster & Agency Command",
    price: 599,
    cadence: "/ month USD",
    description:
      "For boutique booking agencies, artist managers, and regional promoters running multi-act touring calendars.",
    features: [
      "Everything in Tour Manager Pro across up to 10 represented touring acts",
      "Multi-run settlement variance roll-ups & advance deposit reconciliation",
      "Cross-roster 10-state dark-night & support-slot gap matching (250–1,000 cap)",
      "Priority onboarding & historical tour settlement audit review",
    ],
  },
];

function Pricing() {
  const [error, setError] = useState("");
  const [busyPlan, setBusyPlan] = useState<PaidPlan | null>(null);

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
      <Link to="/" className="text-xs font-bold tracking-widest text-accent">
        PRIMAL DIRECTIVE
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
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-line p-4 text-sm">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const featured = plan.id === "tour_pro";
          return (
            <section
              key={plan.id}
              className={`flex flex-col rounded-2xl border p-6 ${
                featured
                  ? "border-[#E25822]/70 bg-[#0A1628]/95 shadow-card"
                  : "border-line bg-surface"
              }`}
            >
              <span className="w-fit rounded-full border border-[#E25822]/40 bg-[#E25822]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffb088]">
                {plan.badge}
              </span>
              <h2 className="mt-3 text-xl font-bold text-fg">{plan.title}</h2>
              <p className="mt-3 tabular text-4xl font-bold text-fg">
                ${plan.price}{" "}
                <span className="text-sm font-normal text-muted">{plan.cadence}</span>
              </p>
              <p className="mt-3 text-sm text-muted">{plan.description}</p>
              <ul className="my-6 flex-1 space-y-2.5 text-sm text-soft">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#E25822]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button disabled={busyPlan !== null} onClick={() => void checkout(plan.id)}>
                {busyPlan === plan.id ? "Opening Stripe…" : `Select ${plan.title}`}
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
