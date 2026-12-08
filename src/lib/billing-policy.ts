export const CHECKOUT_PLANS = ["audit_pass", "tour_pro", "roster_command"] as const;
export type PaidPlan = (typeof CHECKOUT_PLANS)[number];
export type RecurringPaidPlan = "tour_pro" | "roster_command";

export const PLAN_META: Record<
  PaidPlan,
  {
    title: string;
    unitAmountCents: number;
    mode: "payment" | "subscription";
  }
> = {
  audit_pass: {
    title: "Tour Audit Pass",
    unitAmountCents: 29_900,
    mode: "payment",
  },
  tour_pro: {
    title: "Tour Manager Pro",
    unitAmountCents: 19_900,
    mode: "subscription",
  },
  roster_command: {
    title: "Roster & Agency Command",
    unitAmountCents: 59_900,
    mode: "subscription",
  },
};

export const LIVE_PRICES: Record<PaidPlan, string> = {
  audit_pass: "price_live_primal_audit_pass_299",
  tour_pro: "price_live_primal_tour_pro_199",
  roster_command: "price_live_primal_roster_command_599",
};

export function entitledPlan(
  rows: readonly { plan: string; status: string; period_end: string | Date | null }[],
  auditPasses: readonly { status: string }[] = [],
  now = Date.now(),
): "free" | PaidPlan {
  const eligible = rows.filter(
    (r) =>
      ["active", "trialing"].includes(r.status) &&
      r.period_end &&
      new Date(r.period_end).getTime() > now,
  );
  if (eligible.some((r) => r.plan === "roster_command" || r.plan === "studio")) {
    return "roster_command";
  }
  if (eligible.some((r) => r.plan === "tour_pro" || r.plan === "pro")) {
    return "tour_pro";
  }
  if (auditPasses.some((p) => p.status === "paid")) {
    return "audit_pass";
  }
  return "free";
}
