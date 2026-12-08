import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import Stripe from "stripe";

const compiled = ts.transpile(
  readFileSync(new URL("../src/lib/billing-policy.ts", import.meta.url), "utf8"),
  { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
);
const { entitledPlan, LIVE_PRICES, PLAN_META } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);

test("entitledPlan resolves roster_command, tour_pro, and paid audit_pass entitlements accurately", () => {
  const end = new Date(Date.now() + 86400000).toISOString();
  const row = { plan: "roster_command", status: "active", period_end: end };
  assert.equal(entitledPlan([row]), "roster_command");
  assert.equal(entitledPlan([{ ...row, plan: "tour_pro" }]), "tour_pro");
  // Legacy plan aliases remain recognized without breaking existing subscribers
  assert.equal(entitledPlan([{ ...row, plan: "studio" }]), "roster_command");
  assert.equal(entitledPlan([{ ...row, plan: "pro" }]), "tour_pro");
  // One-time paid audit pass grants audit_pass when no recurring sub is active
  assert.equal(entitledPlan([], [{ status: "paid" }]), "audit_pass");
  assert.equal(entitledPlan([], [{ status: "refunded" }]), "free");

  for (const status of ["past_due", "unpaid", "incomplete", "canceled", "paused"]) {
    assert.equal(entitledPlan([{ ...row, status }]), "free");
  }
  assert.equal(entitledPlan([{ ...row, period_end: new Date(0) }]), "free");
  assert.equal(entitledPlan([{ ...row, plan: "other" }]), "free");
  assert.equal(entitledPlan([]), "free");

  assert.equal(PLAN_META.audit_pass.unitAmountCents, 29900);
  assert.equal(PLAN_META.audit_pass.mode, "payment");
  assert.equal(PLAN_META.tour_pro.unitAmountCents, 19900);
  assert.equal(PLAN_META.tour_pro.mode, "subscription");
  assert.equal(PLAN_META.roster_command.unitAmountCents, 59900);
  assert.equal(PLAN_META.roster_command.mode, "subscription");

  assert.notEqual(LIVE_PRICES.audit_pass, LIVE_PRICES.tour_pro);
  assert.notEqual(LIVE_PRICES.tour_pro, LIVE_PRICES.roster_command);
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
