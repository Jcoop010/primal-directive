import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortalSession, getSubscriptionStatus } from "@/lib/stripe";
import { MailboxSettings } from "@/components/mailbox-settings";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/account")({ component: Account });

function planLabel(tier: string) {
  if (tier === "touring_pro") return "Touring Pro";
  if (tier === "starter") return "Starter";
  return "Free";
}

function Account() {
  const user = useCurrentUser();
  const [billing, setBilling] = useState<Awaited<ReturnType<typeof getSubscriptionStatus>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getSubscriptionStatus()
      .then((b) => {
        if (active) setBilling(b);
      })
      .catch(() => {
        if (active) setError("Account services are unavailable. Try refreshing shortly.");
      });
    return () => {
      active = false;
    };
  }, []);

  const isActiveSubscriber =
    Boolean(billing) &&
    billing!.tier !== "free" &&
    ["active", "trialing", "past_due"].includes(billing!.status);

  async function portal() {
    setBusy(true);
    setError("");
    try {
      const result = await createPortalSession();
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Billing unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-6">
        <p className="text-xs font-bold tracking-widest text-accent">YOUR ACCOUNT</p>
        <h2 className="mt-2 font-display text-2xl font-bold">Services under your control.</h2>
        <p className="mt-2 text-sm text-muted">
          Review your plan and connect only the email permissions you need.
        </p>
        {user?.primaryEmail && (
          <p className="mt-2 break-all text-sm text-muted">Signed in as {user.primaryEmail}</p>
        )}
      </section>
      {error && (
        <p role="alert" className="rounded-xl border border-line p-4 text-sm">
          {error}
        </p>
      )}
      <div className="grid gap-6">
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold">Subscription</h2>
            <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
              {billing ? planLabel(billing.tier) : "…"}
            </span>
          </div>
          <p className="text-sm text-muted">
            {billing
              ? `Status: ${billing.status}${
                  billing.interval ? ` · billed ${billing.interval}ly` : ""
                }${
                  billing.currentPeriodEnd
                    ? ` · through ${new Date(billing.currentPeriodEnd).toLocaleDateString()}`
                    : ""
                }`
              : "Loading subscription…"}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/pricing"
              className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
            >
              Compare plans
            </Link>
            <Button disabled={busy || !isActiveSubscriber} onClick={portal}>
              Manage Billing
            </Button>
          </div>
          <p className="text-xs text-muted">
            Stripe hosts Checkout and the Customer Portal. Payment methods and invoices stay in
            Stripe — this app only mirrors your plan entitlement.
          </p>
        </section>
      </div>
      <MailboxSettings />
      <section className="flex flex-wrap gap-5 text-sm">
        <Link to="/help" className="text-accent">
          Help & launch status
        </Link>
        <Link to="/legal" className="text-accent">
          Privacy & service information
        </Link>
      </section>
    </div>
  );
}
