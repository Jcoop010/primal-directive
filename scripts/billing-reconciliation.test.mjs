import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const compile = (s) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpile(s, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }),
  ).toString("base64");

const policy = compile(
  readFileSync(new URL("../src/lib/billing-policy.ts", import.meta.url), "utf8"),
);
const stripePath = pathToFileURL(createRequire(import.meta.url).resolve("stripe")).href;
const source = readFileSync(new URL("../src/lib/billing.server.ts", import.meta.url), "utf8")
  .replace('from "stripe"', `from "${stripePath}"`)
  .replace(
    'import { getSql } from "./db";',
    "const getSql = async () => globalThis.__pdBillingSql;",
  )
  .replace('from "./billing-policy"', `from "${policy}"`);

const { applyStripeEvent, priceFor, resolveAppOrigin, subscriptionState } = await import(
  compile(source)
);

test("billing webhook reconciliation handles audit_pass, tour_pro, and roster_command atomically and idempotently", async () => {
  const db = new PGlite();
  const old = { ...process.env };
  process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_TEST_WEEKEND_PASS_PRICE_ID = "price_test_weekend_pass";
  process.env.STRIPE_TEST_AUDIT_PASS_PRICE_ID = "price_test_audit_pass";
  process.env.STRIPE_TEST_TOUR_PRO_PRICE_ID = "price_test_tour_pro";
  process.env.STRIPE_TEST_ROSTER_COMMAND_PRICE_ID = "price_test_roster_command";
  process.env.STRIPE_TEST_OFF_SEASON_VAULT_PRICE_ID = "price_test_off_season_vault";
  const sqlFor = (client) => ({
    query: async (text, params = []) => (await client.query(text, params)).rows,
    transaction: (work) => db.transaction((tx) => work(sqlFor(tx))),
  });
  globalThis.__pdBillingSql = sqlFor(db);
  try {
    await db.exec(readFileSync(new URL("../migrations/0001_auth.sql", import.meta.url), "utf8"));
    await db.exec(readFileSync(new URL("../migrations/0006_billing.sql", import.meta.url), "utf8"));
    await db.exec(readFileSync(new URL("../migrations/0009_agent_signals.sql", import.meta.url), "utf8"));
    await db.exec(
      readFileSync(
        new URL("../migrations/0018_settlement_auditor_corridor_billing.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        new URL("../migrations/0019_off_season_vault_plan.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      `insert into "user"(id,name,email,"emailVerified") values('artist-a','A','a@example.invalid',true),('artist-b','B','b@example.invalid',true);insert into pd_billing_customers(user_id,customer_id,livemode) values('artist-a','cus_a',false),('artist-b','cus_b',false)`,
    );
    let status = "active";
    let price = "price_test_tour_pro";
    let calls = 0;
    let actualCustomer = "cus_a";
    let sessionCustomer = "cus_b";

    const provider = {
      subscriptions: {
        retrieve: async () => {
          calls++;
          return {
            id: price === "price_test_off_season_vault" ? "sub_b_vault" : "sub_a",
            customer: price === "price_test_off_season_vault" ? "cus_b" : actualCustomer,
            status,
            cancel_at_period_end: false,
            items: {
              data: [
                { price: { id: price }, current_period_end: Math.floor(Date.now() / 1000) + 86400 },
              ],
            },
          };
        },
      },
      checkout: {
        sessions: {
          retrieve: async (id) => {
            const weekend = String(id).includes("weekend");
            return {
              id,
              customer: sessionCustomer,
              payment_status: "paid",
              payment_intent: weekend ? "pi_weekend_1" : "pi_audit_1",
              amount_total: weekend ? 4900 : 29900,
              line_items: {
                data: [
                  {
                    price: {
                      id: weekend ? "price_test_weekend_pass" : "price_test_audit_pass",
                    },
                  },
                ],
              },
            };
          },
        },
      },
    };

    const event = (id, created = 1, customer = "cus_a") => ({
      id,
      type: "customer.subscription.updated",
      livemode: false,
      created,
      data: { object: { id: "sub_a", customer } },
    });

    await applyStripeEvent(event("evt_1"), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "tour_pro");
    assert.equal((await subscriptionState("artist-b")).plan, "free");

    // One-time $299 audit_pass checkout for artist-b
    await applyStripeEvent(
      {
        id: "evt_pass_1",
        type: "checkout.session.completed",
        livemode: false,
        created: 10,
        data: { object: { id: "cs_pass_1", mode: "payment", customer: "cus_b" } },
      },
      provider,
    );
    const bState = await subscriptionState("artist-b");
    assert.equal(bState.plan, "audit_pass");
    assert.equal(bState.auditPasses.length, 1);
    assert.equal(bState.auditPasses[0].amountTotal, 29900);

    await applyStripeEvent(event("evt_1"), provider);
    assert.equal(calls, 1);
    price = "price_test_roster_command";
    await applyStripeEvent(event("evt_2", 2), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "roster_command");
    status = "past_due";
    await applyStripeEvent(event("evt_3", 3), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "free");
    status = "active";
    await applyStripeEvent(event("evt_4", 4), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "roster_command");
    status = "canceled";
    await applyStripeEvent(event("evt_5", 5), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "free");
    status = "active";
    await applyStripeEvent(event("evt_old", 1), provider);
    assert.equal((await subscriptionState("artist-a")).plan, "free");
    actualCustomer = "cus_b";
    await assert.rejects(
      () => applyStripeEvent(event("evt_bad", 6), provider),
      /ownership mismatch/,
    );
    assert.equal(
      (await db.query("select event_id from pd_stripe_events where event_id='evt_bad'")).rows
        .length,
      0,
    );
    const before = calls;
    await applyStripeEvent(event("evt_unrelated", 7, "cus_other_product"), provider);
    assert.equal(calls, before);
    await assert.rejects(
      () => applyStripeEvent({ ...event("evt_live"), livemode: true }, provider),
      /environment mismatch/,
    );

    // One-time $49 weekend_pass checkout for artist-b
    await applyStripeEvent(
      {
        id: "evt_weekend_1",
        type: "checkout.session.completed",
        livemode: false,
        created: 20,
        data: { object: { id: "cs_weekend_1", mode: "payment", customer: "cus_b" } },
      },
      provider,
    );
    const weekendRows = (
      await db.query(
        "select amount_total,price_id from pd_audit_passes where checkout_session_id='cs_weekend_1'",
      )
    ).rows;
    assert.equal(weekendRows.length, 1);
    assert.equal(weekendRows[0].amount_total, 4900);
    assert.equal(weekendRows[0].price_id, "price_test_weekend_pass");

    // $19/mo Off-Season Vault subscription for artist-b (retention tier)
    price = "price_test_off_season_vault";
    await applyStripeEvent(
      {
        id: "evt_vault_1",
        type: "customer.subscription.updated",
        livemode: false,
        created: 21,
        data: { object: { id: "sub_b_vault", customer: "cus_b" } },
      },
      provider,
    );
    const vaultRows = (
      await db.query("select plan from pd_subscriptions where subscription_id='sub_b_vault'")
    ).rows;
    assert.equal(vaultRows.length, 1);
    assert.equal(vaultRows[0].plan, "off_season_vault");
  } finally {
    delete globalThis.__pdBillingSql;
    process.env = old;
    await db.close();
  }
});

test("priceFor fails safely when Stripe price env vars are missing (no fallback Price ids)", () => {
  const old = { ...process.env };
  try {
    process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
    for (const name of [
      "STRIPE_TEST_WEEKEND_PASS_PRICE_ID",
      "STRIPE_TEST_AUDIT_PASS_PRICE_ID",
      "STRIPE_TEST_TOUR_PRO_PRICE_ID",
      "STRIPE_TEST_ROSTER_COMMAND_PRICE_ID",
      "STRIPE_TEST_OFF_SEASON_VAULT_PRICE_ID",
      "STRIPE_LIVE_WEEKEND_PASS_PRICE_ID",
      "STRIPE_LIVE_AUDIT_PASS_PRICE_ID",
      "STRIPE_LIVE_TOUR_PRO_PRICE_ID",
      "STRIPE_LIVE_ROSTER_COMMAND_PRICE_ID",
      "STRIPE_LIVE_OFF_SEASON_VAULT_PRICE_ID",
    ]) {
      delete process.env[name];
    }
    assert.throws(() => priceFor("weekend_pass"), /not configured\. No payment was taken/);
    assert.throws(() => priceFor("off_season_vault"), /not configured\. No payment was taken/);
    assert.throws(() => priceFor("audit_pass"), /not configured\. No payment was taken/);

    // Whitespace-trimmed configured values resolve normally.
    process.env.STRIPE_TEST_WEEKEND_PASS_PRICE_ID = "  price_test_weekend_pass  ";
    assert.equal(priceFor("weekend_pass"), "price_test_weekend_pass");

    // Live mode has no placeholder fallback either.
    process.env.STRIPE_SECRET_KEY = "sk_live_fixture";
    assert.throws(() => priceFor("weekend_pass"), /live price \(STRIPE_LIVE_WEEKEND_PASS_PRICE_ID\)/);
    process.env.STRIPE_LIVE_WEEKEND_PASS_PRICE_ID = "price_live_weekend_pass";
    assert.equal(priceFor("weekend_pass"), "price_live_weekend_pass");
  } finally {
    process.env = old;
  }
});

test("APP_ORIGIN follows APP_ORIGIN / BETTER_AUTH_URL and falls back safely", () => {
  const fallback = "https://primal-directive-loose-ends-co.vercel.app";
  assert.equal(resolveAppOrigin({}), fallback);
  assert.equal(
    resolveAppOrigin({ BETTER_AUTH_URL: "https://primaldirective.app/" }),
    "https://primaldirective.app",
  );
  // An explicit APP_ORIGIN outranks the auth base URL.
  assert.equal(
    resolveAppOrigin({
      APP_ORIGIN: "https://app.example.com",
      BETTER_AUTH_URL: "https://primaldirective.app",
    }),
    "https://app.example.com",
  );
  // Unparsable or non-http(s) input never becomes a return URL.
  assert.equal(resolveAppOrigin({ BETTER_AUTH_URL: "not a url" }), fallback);
  assert.equal(resolveAppOrigin({ APP_ORIGIN: "javascript:alert(1)" }), fallback);
});
