export const CHECKOUT_PLANS = [
  "weekend_pass",
  "audit_pass",
  "tour_pro",
  "roster_command",
  "off_season_vault",
] as const;
export type PaidPlan = (typeof CHECKOUT_PLANS)[number];
export type OneTimePassPlan = "weekend_pass" | "audit_pass";
export type RecurringPaidPlan = "tour_pro" | "roster_command" | "off_season_vault";

/**
 * Single source of truth for paid access. Prices are verified against the
 * live Stripe Price object at checkout and again from the webhook payload,
 * never trusted from the client.
 *
 * - One-time passes (`payment` mode) are recorded in `pd_audit_passes` and
 *   expire by their window; they also cap how many shows a pass covers.
 * - Monthly subscriptions (`subscription` mode) are recorded in
 *   `pd_subscriptions`. `off_season_vault` is a retention tier: it keeps an
 *   account's data in place between tours but does not grant full access.
 */
export const PLAN_META: Record<
  PaidPlan,
  {
    title: string;
    unitAmountCents: number;
    mode: "payment" | "subscription";
    maxShows: number | null;
    windowDays: number | null;
  }
> = {
  weekend_pass: {
    title: "Weekend / Short-Run Pass",
    unitAmountCents: 4_900,
    mode: "payment",
    maxShows: 5,
    windowDays: 21,
  },
  audit_pass: {
    title: "Full Tour Audit Pass",
    unitAmountCents: 29_900,
    mode: "payment",
    maxShows: 20,
    windowDays: 60,
  },
  tour_pro: {
    title: "Tour Manager & Venue Pro",
    unitAmountCents: 19_900,
    mode: "subscription",
    maxShows: null,
    windowDays: null,
  },
  roster_command: {
    title: "Roster & Agency Command",
    unitAmountCents: 59_900,
    mode: "subscription",
    maxShows: null,
    windowDays: null,
  },
  off_season_vault: {
    title: "Off-Season Vault",
    unitAmountCents: 1_900,
    mode: "subscription",
    maxShows: null,
    windowDays: null,
  },
};

/** Plans that grant full settlement-audit access. The Vault is retention-only. */
export const FULL_ACCESS_PLANS: readonly PaidPlan[] = [
  "weekend_pass",
  "audit_pass",
  "tour_pro",
  "roster_command",
];

/** Split the comma-separated friends-beta allowlist into normalized emails. */
export function parseBetaVipEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes("@"));
}

/** Case-insensitive friends-beta allowlist check against BETA_VIP_EMAILS. */
export function isBetaVipEmail(email: string | null | undefined): boolean {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return false;
  return parseBetaVipEmails(process.env.BETA_VIP_EMAILS).includes(normalized);
}

/**
 * Full access is a paid plan/pass, a friends-beta VIP email, or an account
 * marked VIP by a redeemed invite (`user.is_vip`). The allowlists keep
 * designated friends on full free access even after BILLING_ENABLED is
 * turned on for public customers.
 */
export function hasFullAccess(
  plan: string,
  email?: string | null,
  isVip = false,
): boolean {
  if (isVip || isBetaVipEmail(email)) return true;
  return (FULL_ACCESS_PLANS as readonly string[]).includes(plan);
}

/** Normalize a shared invite code: trimmed and case-insensitive. */
export function normalizeInviteCode(raw: string | null | undefined): string {
  return (raw ?? "").trim().toUpperCase();
}

/**
 * Compare a submitted invite code with the configured BETA_INVITE_CODE.
 * Length-independent early exit plus an accumulating XOR keeps the
 * comparison from returning early on the first mismatching character.
 */
export function isValidBetaInviteCode(
  input: string | null | undefined,
  expected: string | undefined,
): boolean {
  const candidate = normalizeInviteCode(input);
  const target = normalizeInviteCode(expected);
  if (!candidate || !target || candidate.length !== target.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ target.charCodeAt(i);
  }
  return diff === 0;
}

type SubscriptionRow = { plan: string; status: string; period_end: string | Date | null };

type AuditPassRow = {
  status: string;
  amountTotal?: number | null;
  amount_total?: number | null;
  purchasedAt?: string | Date | null;
  purchased_at?: string | Date | null;
};

const DAY_MS = 86_400_000;

/**
 * Classify a paid one-time pass by its receipt amount and check its window.
 * Legacy rows recorded before per-pass windows existed carry no purchase
 * timestamp (or an unknown amount); those keep their original `audit_pass`
 * entitlement so existing buyers are never downgraded by this change.
 */
function activePassPlan(pass: AuditPassRow, now: number): OneTimePassPlan | null {
  if (pass.status !== "paid") return null;
  const amount = Number(pass.amountTotal ?? pass.amount_total) || null;
  const plan: OneTimePassPlan =
    amount === PLAN_META.weekend_pass.unitAmountCents ? "weekend_pass" : "audit_pass";
  const purchasedRaw = pass.purchasedAt ?? pass.purchased_at;
  if (!purchasedRaw) return plan;
  const purchased = new Date(purchasedRaw).getTime();
  if (!Number.isFinite(purchased)) return plan;
  const windowDays = PLAN_META[plan].windowDays ?? 0;
  return purchased + windowDays * DAY_MS > now ? plan : null;
}

export function entitledPlan(
  rows: readonly SubscriptionRow[],
  auditPasses: readonly AuditPassRow[] = [],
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
  const passPlans = auditPasses
    .map((p) => activePassPlan(p, now))
    .filter((p): p is OneTimePassPlan => p !== null);
  if (passPlans.includes("audit_pass")) return "audit_pass";
  if (passPlans.includes("weekend_pass")) return "weekend_pass";
  if (eligible.some((r) => r.plan === "off_season_vault")) {
    return "off_season_vault";
  }
  return "free";
}
