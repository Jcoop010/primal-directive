import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import Stripe from "stripe";

const compiled = ts.transpile(
  readFileSync(new URL("../src/lib/billing-policy.ts", import.meta.url), "utf8"),
  { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
);
const { CHECKOUT_PLANS, entitledPlan, hasFullAccess, isBetaVipEmail, isValidBetaInviteCode, normalizeInviteCode, parseBetaVipEmails, PLAN_META } =
  await import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));

test("BETA_VIP_EMAILS grants friends full access when billing is enabled", () => {
  const old = process.env.BETA_VIP_EMAILS;
  try {
    process.env.BETA_VIP_EMAILS = " Friend@Example.com , ,vip-two@example.com ";
    assert.deepEqual(parseBetaVipEmails(process.env.BETA_VIP_EMAILS), [
      "friend@example.com",
      "vip-two@example.com",
    ]);
    assert.equal(isBetaVipEmail("FRIEND@example.COM"), true);
    assert.equal(isBetaVipEmail("stranger@example.com"), false);
    assert.equal(isBetaVipEmail(undefined), false);

    // VIPs keep full access even with no paid plan (billing enabled for public customers)
    assert.equal(hasFullAccess("free", "friend@example.com"), true);
    // Non-VIP unpaid users remain gated
    assert.equal(hasFullAccess("free", "stranger@example.com"), false);
    assert.equal(hasFullAccess("off_season_vault", "stranger@example.com"), false);
    // Paid plans keep working unchanged
    assert.equal(hasFullAccess("tour_pro", "stranger@example.com"), true);

    delete process.env.BETA_VIP_EMAILS;
    assert.equal(hasFullAccess("free", "friend@example.com"), false);
  } finally {
    if (old === undefined) delete process.env.BETA_VIP_EMAILS;
    else process.env.BETA_VIP_EMAILS = old;
  }
});

test("invite codes normalize and compare against BETA_INVITE_CODE", () => {
  assert.equal(normalizeInviteCode("  corridor-2026 "), "CORRIDOR-2026");
  assert.equal(normalizeInviteCode(undefined), "");
  assert.equal(isValidBetaInviteCode(" corridor-2026 ", "CORRIDOR-2026"), true);
  assert.equal(isValidBetaInviteCode("corridor-2025", "CORRIDOR-2026"), false);
  assert.equal(isValidBetaInviteCode("corridor", "CORRIDOR-2026"), false);
  assert.equal(isValidBetaInviteCode("", "CORRIDOR-2026"), false);
  assert.equal(isValidBetaInviteCode("any-code", undefined), false);
  // A redeemed invite marks the account VIP, which grants full access.
  assert.equal(hasFullAccess("free", "stranger@example.com", true), true);
  assert.equal(hasFullAccess("off_season_vault", "stranger@example.com", true), true);
  assert.equal(hasFullAccess("free", "stranger@example.com", false), false);
});

const DAY_MS = 86_400_000;
const pass = (amountTotal, daysAgo) => ({
  status: "paid",
  amountTotal,
  purchasedAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
});

test("PLAN_META standardizes the five paid tiers (amounts, modes, caps, windows)", () => {
  assert.deepEqual(CHECKOUT_PLANS, [
    "weekend_pass",
    "audit_pass",
    "tour_pro",
    "roster_command",
    "off_season_vault",
  ]);

  assert.equal(PLAN_META.weekend_pass.title, "Weekend / Short-Run Pass");
  assert.equal(PLAN_META.weekend_pass.unitAmountCents, 4_900);
  assert.equal(PLAN_META.weekend_pass.mode, "payment");
  assert.equal(PLAN_META.weekend_pass.maxShows, 5);
  assert.equal(PLAN_META.weekend_pass.windowDays, 21);

  assert.equal(PLAN_META.audit_pass.title, "Full Tour Audit Pass");
  assert.equal(PLAN_META.audit_pass.unitAmountCents, 29_900);
  assert.equal(PLAN_META.audit_pass.mode, "payment");
  assert.equal(PLAN_META.audit_pass.maxShows, 20);
  assert.equal(PLAN_META.audit_pass.windowDays, 60);

  assert.equal(PLAN_META.tour_pro.title, "Tour Manager & Venue Pro");
  assert.equal(PLAN_META.tour_pro.unitAmountCents, 19_900);
  assert.equal(PLAN_META.tour_pro.mode, "subscription");

  assert.equal(PLAN_META.roster_command.title, "Roster & Agency Command");
  assert.equal(PLAN_META.roster_command.unitAmountCents, 59_900);
  assert.equal(PLAN_META.roster_command.mode, "subscription");

  assert.equal(PLAN_META.off_season_vault.title, "Off-Season Vault");
  assert.equal(PLAN_META.off_season_vault.unitAmountCents, 1_900);
  assert.equal(PLAN_META.off_season_vault.mode, "subscription");

  // Every tier has a distinct price so webhook Price mapping stays unambiguous.
  assert.equal(new Set(Object.values(PLAN_META).map((m) => m.unitAmountCents)).size, 5);
});

test("entitledPlan resolves roster_command, tour_pro, passes, and vault accurately", () => {
  const end = new Date(Date.now() + 86400000).toISOString();
  const row = { plan: "roster_command", status: "active", period_end: end };
  assert.equal(entitledPlan([row]), "roster_command");
  assert.equal(entitledPlan([{ ...row, plan: "tour_pro" }]), "tour_pro");
  // Legacy plan aliases remain recognized without breaking existing subscribers
  assert.equal(entitledPlan([{ ...row, plan: "studio" }]), "roster_command");
  assert.equal(entitledPlan([{ ...row, plan: "pro" }]), "tour_pro");
  // Recurring plans outrank one-time passes and the retention vault
  assert.equal(entitledPlan([{ ...row, plan: "tour_pro" }], [pass(4_900, 1)]), "tour_pro");
  assert.equal(
    entitledPlan([{ ...row, plan: "off_season_vault" }], [pass(4_900, 1)]),
    "weekend_pass",
  );
  assert.equal(
    entitledPlan([
      { ...row, plan: "off_season_vault" },
      { ...row, plan: "tour_pro" },
    ]),
    "tour_pro",
  );

  // One-time passes expire by their window (21 days weekend / 60 days full tour)
  assert.equal(entitledPlan([], [pass(4_900, 0)]), "weekend_pass");
  assert.equal(entitledPlan([], [pass(4_900, 20)]), "weekend_pass");
  assert.equal(entitledPlan([], [pass(4_900, 22)]), "free");
  assert.equal(entitledPlan([], [pass(29_900, 59)]), "audit_pass");
  assert.equal(entitledPlan([], [pass(29_900, 61)]), "free");
  assert.equal(entitledPlan([], [pass(4_900, 30), pass(29_900, 1)]), "audit_pass");
  // Legacy rows without purchase metadata keep their audit_pass entitlement
  assert.equal(entitledPlan([], [{ status: "paid" }]), "audit_pass");
  assert.equal(entitledPlan([], [{ ...pass(4_900, 1), status: "refunded" }]), "free");

  // Off-Season Vault is a paid retention tier, not full access
  assert.equal(entitledPlan([{ ...row, plan: "off_season_vault" }]), "off_season_vault");
  assert.equal(hasFullAccess("off_season_vault"), false);
  assert.equal(hasFullAccess("weekend_pass"), true);
  assert.equal(hasFullAccess("audit_pass"), true);
  assert.equal(hasFullAccess("tour_pro"), true);
  assert.equal(hasFullAccess("roster_command"), true);
  assert.equal(hasFullAccess("free"), false);

  for (const status of ["past_due", "unpaid", "incomplete", "canceled", "paused"]) {
    assert.equal(entitledPlan([{ ...row, status }]), "free");
  }
  assert.equal(entitledPlan([{ ...row, period_end: new Date(0) }]), "free");
  assert.equal(entitledPlan([{ ...row, plan: "other" }]), "free");
  assert.equal(entitledPlan([]), "free");
});

test("Stripe signatures require original body, current timestamp and correct signing secret", () => {
  const stripe = new Stripe("sk_test_fixture");
  const body = JSON.stringify({ id: "evt_test", object: "event" });
  const secret = "whsec_fixture";
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret });
  assert.equal(stripe.webhooks.constructEvent(body, signature, secret).id, "evt_test");
  assert.throws(() => stripe.webhooks.constructEvent(body + " ", signature, secret));
  assert.throws(() => stripe.webhooks.constructEvent(body, signature, "whsec_wrong"));
  const stale = stripe.webhooks.generateTestHeaderString({ payload: body, secret, timestamp: 1 });
  assert.throws(() => stripe.webhooks.constructEvent(body, stale, secret));
});
