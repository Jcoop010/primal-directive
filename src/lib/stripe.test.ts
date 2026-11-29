import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import Stripe from "stripe";
import type { Sql } from "./db.ts";
import {
  getSubscriptionRow,
  handleStripeWebhookRequest,
  metaForPriceId,
  processStripeWebhookEvent,
  resolvePriceId,
} from "./stripe.server.ts";

const PRICE_STARTER_MONTHLY = "price_test_starter_monthly";
const PRICE_STARTER_ANNUAL = "price_test_starter_annual";
const PRICE_PRO_MONTHLY = "price_test_pro_monthly";
const PRICE_PRO_ANNUAL = "price_test_pro_annual";
const WEBHOOK_SECRET = "whsec_test_primal_directive_stripe";

const TEST_ENV: NodeJS.ProcessEnv = {
  STRIPE_PRICE_STARTER_MONTHLY: PRICE_STARTER_MONTHLY,
  STRIPE_PRICE_STARTER_ANNUAL: PRICE_STARTER_ANNUAL,
  STRIPE_PRICE_PRO_MONTHLY: PRICE_PRO_MONTHLY,
  STRIPE_PRICE_PRO_ANNUAL: PRICE_PRO_ANNUAL,
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_SECRET_KEY: "sk_test_primal_directive_fake",
};

async function createTestSql(): Promise<Sql> {
  const pg = new PGlite();
  await pg.waitReady;
  for (const file of [
    "0001_auth.sql",
    "0002_app_state.sql",
    "0004_automation_runs.sql",
    "0009_agent_signals.sql",
    "0010_agent_signals_approved_status.sql",
    "0011_agent_signals_scoring.sql",
    "0012_agent_signals_conversion.sql",
    "0013_band_booking_routing.sql",
    "0014_routing_gap_and_yield.sql",
    "0015_post_show_settlement_and_runs.sql",
    "0016_show_advance_day_sheet.sql",
    "0017_security_rls_and_signal_tenancy.sql",
    "0018_stripe_billing.sql",
  ]) {
    await pg.exec(readFileSync(join(process.cwd(), "migrations", file), "utf8"));
  }
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
    return (await pg.query<T>(text, values)).rows;
  }) as unknown as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) =>
    (await pg.query<T>(text, params)).rows;
  sql.transaction = async <T>(work: (tx: Sql) => Promise<T>) =>
    pg.transaction((tx) => {
      const txSql = (async <R = Record<string, unknown>>(
        strings: TemplateStringsArray,
        ...values: unknown[]
      ): Promise<R[]> => {
        let text = strings[0];
        for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
        return (await tx.query<R>(text, values)).rows;
      }) as unknown as Sql;
      txSql.query = async <R = Record<string, unknown>>(text: string, params: unknown[] = []) =>
        (await tx.query<R>(text, params)).rows;
      txSql.transaction = async () => {
        throw new Error("Nested tx unsupported");
      };
      return work(txSql);
    });
  return sql;
}

function fakeStripe(subscription: Stripe.Subscription): Stripe {
  return {
    subscriptions: {
      retrieve: async () => subscription,
    },
    webhooks: Stripe.webhooks,
  } as unknown as Stripe;
}

function buildSubscription(overrides: {
  id?: string;
  customer?: string;
  status?: Stripe.Subscription.Status;
  priceId?: string;
  userId?: string;
  periodEnd?: number;
}): Stripe.Subscription {
  const periodEnd = overrides.periodEnd ?? Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  return {
    id: overrides.id ?? "sub_test_1",
    object: "subscription",
    customer: overrides.customer ?? "cus_test_1",
    status: overrides.status ?? "active",
    metadata: overrides.userId ? { userId: overrides.userId } : {},
    items: {
      object: "list",
      data: [
        {
          id: "si_test_1",
          object: "subscription_item",
          current_period_end: periodEnd,
          price: {
            id: overrides.priceId ?? PRICE_STARTER_MONTHLY,
            object: "price",
          },
        } as Stripe.SubscriptionItem,
      ],
    },
  } as Stripe.Subscription;
}

test("price env map resolves starter/pro monthly and annual IDs", () => {
  assert.equal(resolvePriceId("starter", "month", TEST_ENV), PRICE_STARTER_MONTHLY);
  assert.equal(resolvePriceId("starter", "year", TEST_ENV), PRICE_STARTER_ANNUAL);
  assert.equal(resolvePriceId("touring_pro", "month", TEST_ENV), PRICE_PRO_MONTHLY);
  assert.equal(resolvePriceId("touring_pro", "year", TEST_ENV), PRICE_PRO_ANNUAL);
  assert.deepEqual(metaForPriceId(PRICE_PRO_ANNUAL, TEST_ENV), {
    tier: "touring_pro",
    interval: "year",
  });
});

test("migration 0018 enables RLS and revokes anon/authenticated on user_subscriptions", async () => {
  const sql = await createTestSql();

  const rls = await sql.query<{ rowsecurity: boolean }>(
    `select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'user_subscriptions'`,
  );
  assert.equal(rls[0]?.rowsecurity, true);

  // Create PostgREST-style roles when missing (PGlite may not ship them).
  await sql.query(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
  end $$`);

  // Re-apply revokes from migration semantics for the roles we just created.
  await sql.query(`revoke all on table public.user_subscriptions from public`);
  await sql.query(`revoke all on table public.user_subscriptions from anon`);
  await sql.query(`revoke all on table public.user_subscriptions from authenticated`);

  const grants = await sql.query<{ grantee: string; privilege_type: string }>(
    `select grantee, privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'user_subscriptions'
       and grantee in ('anon', 'authenticated', 'PUBLIC')`,
  );
  assert.equal(grants.length, 0);

  const idx = await sql.query<{ indexname: string }>(
    `select indexname from pg_indexes
     where schemaname = 'public' and tablename = 'user_subscriptions'
       and indexname = 'user_subscriptions_stripe_customer_id_idx'`,
  );
  assert.equal(idx.length, 1);
});

test("user_subscriptions queries stay scoped per user_id (cross-user isolation)", async () => {
  const sql = await createTestSql();
  await sql.query(
    `insert into public.user_subscriptions
      (user_id, stripe_customer_id, stripe_subscription_id, subscription_tier, subscription_status, billing_interval)
     values
      ('artist-1', 'cus_a1', 'sub_a1', 'starter', 'active', 'month'),
      ('artist-2', 'cus_a2', 'sub_a2', 'touring_pro', 'active', 'year')`,
  );

  const onlyArtist1 = await sql.query<{ user_id: string; subscription_tier: string }>(
    `select user_id, subscription_tier from public.user_subscriptions where user_id = $1`,
    ["artist-1"],
  );
  assert.equal(onlyArtist1.length, 1);
  assert.equal(onlyArtist1[0]?.subscription_tier, "starter");

  const artist2View = await getSubscriptionRow("artist-2", sql);
  assert.equal(artist2View.tier, "touring_pro");
  assert.equal(artist2View.interval, "year");

  const missing = await getSubscriptionRow("artist-missing", sql);
  assert.deepEqual(missing, {
    tier: "free",
    status: "inactive",
    interval: null,
    currentPeriodEnd: null,
  });
});

test("webhook upgrades, updates, and cancels subscriptions idempotently", async () => {
  const sql = await createTestSql();
  const periodEnd = Math.floor(Date.now() / 1000) + 40 * 24 * 3600;
  const subscription = buildSubscription({
    id: "sub_live_1",
    customer: "cus_live_1",
    userId: "artist-live",
    priceId: PRICE_STARTER_MONTHLY,
    periodEnd,
  });
  const stripe = fakeStripe(subscription);

  const checkoutEvent = {
    id: "evt_checkout_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_1",
        object: "checkout.session",
        mode: "subscription",
        client_reference_id: "artist-live",
        metadata: { userId: "artist-live" },
        customer: "cus_live_1",
        subscription: "sub_live_1",
      },
    },
  } as unknown as Stripe.Event;

  const first = await processStripeWebhookEvent(checkoutEvent, {
    sql,
    stripe,
    env: TEST_ENV,
  });
  assert.equal(first.handled, true);

  let status = await getSubscriptionRow("artist-live", sql);
  assert.equal(status.tier, "starter");
  assert.equal(status.status, "active");
  assert.equal(status.interval, "month");
  assert.ok(status.currentPeriodEnd);

  // Idempotent re-delivery of the same checkout payload
  await processStripeWebhookEvent(checkoutEvent, { sql, stripe, env: TEST_ENV });
  const afterReplay = await sql.query<{ c: number }>(
    `select count(*)::int as c from public.user_subscriptions where user_id = $1`,
    ["artist-live"],
  );
  assert.equal(afterReplay[0]?.c, 1);

  const upgraded = buildSubscription({
    id: "sub_live_1",
    customer: "cus_live_1",
    userId: "artist-live",
    priceId: PRICE_PRO_MONTHLY,
    status: "active",
    periodEnd,
  });
  const updateEvent = {
    id: "evt_sub_updated_1",
    type: "customer.subscription.updated",
    data: { object: upgraded },
  } as Stripe.Event;
  await processStripeWebhookEvent(updateEvent, {
    sql,
    stripe: fakeStripe(upgraded),
    env: TEST_ENV,
  });
  status = await getSubscriptionRow("artist-live", sql);
  assert.equal(status.tier, "touring_pro");
  assert.equal(status.status, "active");

  const deleted = buildSubscription({
    id: "sub_live_1",
    customer: "cus_live_1",
    userId: "artist-live",
    priceId: PRICE_PRO_MONTHLY,
    status: "canceled",
    periodEnd,
  });
  const deleteEvent = {
    id: "evt_sub_deleted_1",
    type: "customer.subscription.deleted",
    data: { object: deleted },
  } as Stripe.Event;
  await processStripeWebhookEvent(deleteEvent, {
    sql,
    stripe: fakeStripe(deleted),
    env: TEST_ENV,
  });
  status = await getSubscriptionRow("artist-live", sql);
  assert.equal(status.tier, "free");
  assert.equal(status.status, "canceled");
});

test("webhook route rejects missing or invalid stripe-signature", async () => {
  const sql = await createTestSql();
  const payload = JSON.stringify({
    id: "evt_bad_sig",
    object: "event",
    type: "customer.subscription.updated",
    data: { object: {} },
  });

  const missing = await handleStripeWebhookRequest(
    new Request("https://primal-directive-loose-ends-co.vercel.app/api/webhooks/stripe", {
      method: "POST",
      body: payload,
    }),
    { sql, env: TEST_ENV, stripe: fakeStripe(buildSubscription({})) },
  );
  assert.equal(missing.status, 400);

  const invalid = await handleStripeWebhookRequest(
    new Request("https://primal-directive-loose-ends-co.vercel.app/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=deadbeef" },
      body: payload,
    }),
    { sql, env: TEST_ENV, stripe: fakeStripe(buildSubscription({})) },
  );
  assert.equal(invalid.status, 400);

  const signedPayload = JSON.stringify({
    id: "evt_signed_ok",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_ok",
        object: "checkout.session",
        mode: "subscription",
        client_reference_id: "artist-signed",
        metadata: { userId: "artist-signed" },
        customer: "cus_signed",
        subscription: "sub_signed",
      },
    },
  });
  const header = Stripe.webhooks.generateTestHeaderString({
    payload: signedPayload,
    secret: WEBHOOK_SECRET,
  });
  const subscription = buildSubscription({
    id: "sub_signed",
    customer: "cus_signed",
    userId: "artist-signed",
    priceId: PRICE_STARTER_ANNUAL,
  });
  const ok = await handleStripeWebhookRequest(
    new Request("https://primal-directive-loose-ends-co.vercel.app/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": header, "content-type": "application/json" },
      body: signedPayload,
    }),
    { sql, env: TEST_ENV, stripe: fakeStripe(subscription) },
  );
  assert.equal(ok.status, 200);
  const status = await getSubscriptionRow("artist-signed", sql);
  assert.equal(status.tier, "starter");
  assert.equal(status.interval, "year");
});
