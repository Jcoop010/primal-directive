import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createCheckoutSession, getSubscriptionStatus } from "@/lib/stripe";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({ component: Pricing });

type Interval = "month" | "year";
type PaidTier = "starter" | "touring_pro";

const PLANS = [
  {
    id: "starter" as const,
    title: "Starter",
    monthly: 19,
    description: "For independent artists managing their booking pipeline.",
    features: [
      "Artist workspace and booking pipeline",
      "Calendar, contacts, tour economics and merch",
      "AI-assisted research and personalized drafts",
      "Approval-based Gmail sending after release verification",
    ],
  },
  {
    id: "touring_pro" as const,
    title: "Touring Pro",
    monthly: 49,
    description: "For working bands running multi-city shows and settlements.",
    features: [
      "Everything in Starter",
      "Tour routing, day-sheet logistics, and settlement tools",
      "Priority signal triage for booking leads",
      "Same account-level sending safety limits",
    ],
  },
] as const;

function planBadgeLabel(tier: string) {
  if (tier === "touring_pro") return "Touring Pro";
  if (tier === "starter") return "Starter";
  return "Free";
}

function Pricing() {
  const [interval, setInterval] = useState<Interval>("month");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<PaidTier | null>(null);
  const [currentTier, setCurrentTier] = useState<string>("free");
  const [status, setStatus] = useState<string>("inactive");

  useEffect(() => {
    let active = true;
    getSubscriptionStatus()
      .then((s) => {
        if (!active) return;
        setCurrentTier(s.tier);
        setStatus(s.status);
      })
      .catch(() => {
        /* signed-out visitors still see pricing */
      });
    return () => {
      active = false;
    };
  }, []);

  async function checkout(tier: PaidTier) {
    setBusy(tier);
    setError("");
    try {
      const result = await createCheckoutSession({ data: { tier, interval } });
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in to choose your plan");
    } finally {
      setBusy(null);
    }
  }

  const annualMultiplier = 10; // 2 months free → 10× monthly

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-5 py-10">
      <Link to="/" className="text-xs font-bold tracking-widest text-accent">
        PRIMAL DIRECTIVE
      </Link>
      <div>
        <h1 className="font-display text-4xl font-extrabold">
          Run the business behind your music.
        </h1>
        <p className="mt-4 max-w-2xl text-muted">
          Keep bookings, relationships, show finances, tour plans and merch in one artist
          workspace. Checkout is hosted by Stripe — no card forms on this site.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold">
          Current plan
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent">
            {planBadgeLabel(currentTier)}
          </span>
          {status !== "inactive" && (
            <span className="tabular-nums text-muted">{status}</span>
          )}
        </p>
      </div>

      <div
        className="inline-flex rounded-xl border border-line bg-surface p-1"
        role="group"
        aria-label="Billing interval"
      >
        <button
          type="button"
          className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${
            interval === "month" ? "bg-accent text-accent-fg" : "text-muted"
          }`}
          onClick={() => setInterval("month")}
        >
          Monthly
        </button>
        <button
          type="button"
          className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${
            interval === "year" ? "bg-accent text-accent-fg" : "text-muted"
          }`}
          onClick={() => setInterval("year")}
        >
          Annual (2 months free)
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-line p-4">
          {error}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {PLANS.map((plan) => {
          const price =
            interval === "month" ? plan.monthly : plan.monthly * annualMultiplier;
          const suffix = interval === "month" ? "/ month USD" : "/ year USD";
          return (
            <section
              key={plan.id}
              className="flex flex-col rounded-2xl border border-line bg-surface p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold">{plan.title}</h2>
                {currentTier === plan.id && (
                  <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
                    Your plan
                  </span>
                )}
              </div>
              <p className="mt-4 text-4xl font-bold tabular-nums">
                ${price}
                <span className="text-sm font-normal text-muted"> {suffix}</span>
              </p>
              {interval === "month" ? (
                <p className="mt-1 text-sm text-muted">${plan.monthly}/mo</p>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  ${plan.monthly}/mo billed annually
                </p>
              )}
              <p className="mt-4 text-sm text-muted">{plan.description}</p>
              <ul className="my-6 flex-1 space-y-3 text-sm">
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <Button disabled={busy !== null} onClick={() => checkout(plan.id)}>
                {busy === plan.id ? "Redirecting…" : `Choose ${plan.title}`}
              </Button>
            </section>
          );
        })}
      </div>

      <p className="text-sm text-muted">
        Payments are processed by Stripe Checkout. Manage payment methods, invoices, and
        cancellation from Account → Manage Billing after you subscribe.
      </p>
      <div className="flex flex-wrap gap-5 text-sm text-accent">
        <Link to="/">Sign in / create account</Link>
        <Link to="/account">Manage your account</Link>
        <Link to="/help">Help</Link>
        <Link to="/legal">Privacy & service information</Link>
      </div>
    </div>
  );
}
