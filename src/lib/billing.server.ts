import Stripe from "stripe";
import { getSql } from "./db";
import {
  entitledPlan,
  hasFullAccess,
  isBetaVipEmail,
  PLAN_META,
  type OneTimePassPlan,
  type PaidPlan,
} from "./billing-policy";

function originFromUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Base URL for Stripe return links. Prefer an explicit APP_ORIGIN, then the
 * Better Auth base URL (which tracks the deployed domain), then the known
 * production URL. Never invents a host from unparsable input.
 */
export function resolveAppOrigin(env: Record<string, string | undefined> = process.env): string {
  return (
    originFromUrl(env.APP_ORIGIN) ??
    originFromUrl(env.APP_URL) ??
    originFromUrl(env.BETTER_AUTH_URL) ??
    "https://primaldirective.tech"
  );
}

export const APP_ORIGIN = resolveAppOrigin();

const LIVE_PRICE_ENV: Record<PaidPlan, string> = {
  weekend_pass: "STRIPE_LIVE_WEEKEND_PASS_PRICE_ID",
  audit_pass: "STRIPE_LIVE_AUDIT_PASS_PRICE_ID",
  tour_pro: "STRIPE_LIVE_TOUR_PRO_PRICE_ID",
  roster_command: "STRIPE_LIVE_ROSTER_COMMAND_PRICE_ID",
  off_season_vault: "STRIPE_LIVE_OFF_SEASON_VAULT_PRICE_ID",
};

const TEST_PRICE_ENV: Record<PaidPlan, string> = {
  weekend_pass: "STRIPE_TEST_WEEKEND_PASS_PRICE_ID",
  audit_pass: "STRIPE_TEST_AUDIT_PASS_PRICE_ID",
  tour_pro: "STRIPE_TEST_TOUR_PRO_PRICE_ID",
  roster_command: "STRIPE_TEST_ROSTER_COMMAND_PRICE_ID",
  off_season_vault: "STRIPE_TEST_OFF_SEASON_VAULT_PRICE_ID",
};

function priceEnvFor(plan: PaidPlan, live: boolean): string {
  return live ? LIVE_PRICE_ENV[plan] : TEST_PRICE_ENV[plan];
}

/** Env-configured Price id for a plan, or "" when unset. Never invents an id. */
function configuredPriceId(plan: PaidPlan, live: boolean): string {
  return process.env[priceEnvFor(plan, live)]?.trim() ?? "";
}

export function billingConfiguration() {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  const live = /^(sk|rk)_live_/.test(key);
  // Live billing stays closed until every plan has a real configured Price:
  // a missing env var must fail safely instead of falling back to a
  // placeholder Price id that was never verified in Stripe.
  const pricesConfigured = (Object.keys(LIVE_PRICE_ENV) as PaidPlan[]).every((plan) =>
    Boolean(configuredPriceId(plan, live)),
  );
  const enabled =
    process.env.BILLING_ENABLED === "true" &&
    Boolean(key && process.env.STRIPE_WEBHOOK_SECRET) &&
    (!live || process.env.STRIPE_LIVE_VERIFIED === "true") &&
    pricesConfigured;
  return { enabled, live, pricesConfigured };
}

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Billing is not configured");
  return new Stripe(key, { maxNetworkRetries: 1, timeout: 10000 });
}

/**
 * Resolve the Stripe Price id for checkout. Throws when the env var for the
 * current mode (live or test) is missing, so checkout fails before any
 * Stripe call — and therefore before any charge — instead of using a
 * fabricated fallback Price id.
 */
export function priceFor(plan: PaidPlan): string {
  const live = billingConfiguration().live;
  const price = configuredPriceId(plan, live);
  if (!price) {
    throw new Error(
      `Stripe ${live ? "live" : "test"} price (${priceEnvFor(plan, live)}) is not configured. No payment was taken.`,
    );
  }
  return price;
}

/**
 * Map a webhook Price id back to a plan for the event's mode. Returns "free"
 * for unknown or unconfigured Prices; unlike `priceFor` this never throws,
 * so one missing Price env var cannot block unrelated billing events.
 */
function planForPriceId(priceId: string, live: boolean): PaidPlan | "free" {
  if (!priceId) return "free";
  if (priceId === configuredPriceId("roster_command", live)) return "roster_command";
  if (priceId === configuredPriceId("tour_pro", live)) return "tour_pro";
  if (priceId === configuredPriceId("off_season_vault", live)) return "off_season_vault";
  return "free";
}

function passPlanForPriceId(priceId: string, live: boolean): OneTimePassPlan | null {
  if (!priceId) return null;
  if (priceId === configuredPriceId("audit_pass", live)) return "audit_pass";
  if (priceId === configuredPriceId("weekend_pass", live)) return "weekend_pass";
  return null;
}

export async function subscriptionState(userId: string) {
  const sql = await getSql();
  const rows = await sql.query<{
    plan: string;
    status: string;
    period_end: Date | null;
    cancel_at_period_end: boolean;
  }>(
    "select plan,status,period_end,cancel_at_period_end from pd_subscriptions where user_id=$1 order by updated_at desc",
    [userId],
  );
  const passes = await sql.query<{
    checkout_session_id: string;
    price_id: string;
    amount_total: number;
    status: string;
    purchased_at: Date;
  }>(
    "select checkout_session_id,price_id,amount_total,status,purchased_at from pd_audit_passes where user_id=$1 order by purchased_at desc",
    [userId],
  );
  const customers = await sql.query<{ customer_id: string }>(
    "select customer_id from pd_billing_customers where user_id=$1",
    [userId],
  );
  return {
    plan: entitledPlan(rows, passes),
    subscriptions: rows.map((r) => ({
      ...r,
      period_end: r.period_end ? new Date(r.period_end).toISOString() : null,
    })),
    auditPasses: passes.map((p) => ({
      checkoutSessionId: p.checkout_session_id,
      priceId: p.price_id,
      amountTotal: Number(p.amount_total) || 0,
      status: p.status,
      purchasedAt: new Date(p.purchased_at).toISOString(),
    })),
    hasCustomer: customers.length > 0,
  };
}

export async function requirePaid(userId: string, rosterOnly = false) {
  if (!billingConfiguration().enabled) return;
  const state = await subscriptionState(userId);
  const sql = await getSql();
  const rows = await sql.query<{ email: string; is_vip: boolean }>(
    'select email, is_vip from "user" where id=$1',
    [userId],
  );
  const email = rows[0]?.email ?? null;
  const vip = Boolean(rows[0]?.is_vip) || isBetaVipEmail(email);
  // Off-Season Vault is retention-only: it preserves an account between
  // tours without granting full settlement-audit access. Friends-beta VIPs
  // (BETA_VIP_EMAILS or a redeemed BETA_INVITE_CODE) keep full free access
  // even when billing is enabled.
  if (!hasFullAccess(state.plan, email, vip) || (rosterOnly && state.plan !== "roster_command" && !vip)) {
    throw new Error(
      rosterOnly
        ? "Roster & Agency Command subscription required"
        : "Weekend / Short-Run Pass, Full Tour Audit Pass, Tour Manager & Venue Pro, or Roster & Agency Command access required",
    );
  }
}

/** Resolve ownership through our persisted Stripe customer mapping, never event metadata. */
export async function applyStripeEvent(event: Stripe.Event, stripe: Stripe = stripeClient()) {
  if (event.livemode !== billingConfiguration().live) {
    throw new Error("Stripe environment mismatch");
  }
  const supported = [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "invoice.paid",
    "invoice.payment_failed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
  ];
  if (!supported.includes(event.type)) return;

  const object = event.data.object as unknown as {
    id: string;
    mode?: string;
    subscription?: string | { id: string };
    parent?: { subscription_details?: { subscription?: string | { id: string } } };
  };
  const customerRef = (event.data.object as unknown as { customer?: string | { id: string } })
    .customer;
  const customerId = typeof customerRef === "string" ? customerRef : customerRef?.id;
  if (!customerId) throw new Error("Stripe customer missing");

  const reference = event.type.startsWith("customer.subscription.")
    ? object.id
    : (object.subscription ?? object.parent?.subscription_details?.subscription);
  const subscriptionId = typeof reference === "string" ? reference : reference?.id;

  const isOneTimeCheckout =
    (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded") &&
    !subscriptionId &&
    object.mode === "payment";

  if (!subscriptionId && !isOneTimeCheckout) return;

  const database = await getSql();
  await database.transaction(async (sql) => {
    const locked = await sql.query<{ user_id: string }>(
      "select user_id from pd_billing_customers where customer_id=$1 and livemode=$2 for update",
      [customerId, event.livemode],
    );
    if (locked.length !== 1) return;
    if (
      (await sql.query("select event_id from pd_stripe_events where event_id=$1", [event.id]))
        .length
    ) {
      return;
    }

    if (isOneTimeCheckout) {
      const session = await stripe.checkout.sessions.retrieve(object.id, {
        expand: ["line_items"],
      });
      const actualCustomer =
        typeof session.customer === "string" ? session.customer : session.customer?.id;
      if (actualCustomer !== customerId) throw new Error("Stripe ownership mismatch");
      const priceId = session.line_items?.data[0]?.price?.id ?? "";
      const passPlan = passPlanForPriceId(priceId, event.livemode);
      if (!passPlan || session.payment_status !== "paid") return;
      if (session.amount_total !== PLAN_META[passPlan].unitAmountCents) return;
      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? null;

      await sql.query(
        `with receipt as (
           insert into pd_stripe_events(event_id,event_type) values($1,$2) on conflict do nothing returning event_id
         )
         insert into pd_audit_passes(checkout_session_id,user_id,customer_id,payment_intent_id,price_id,amount_total,status,event_created)
         select $3,$4,$5,$6,$7,$8,'paid',$9 from receipt
         on conflict(checkout_session_id) do update set
           status=excluded.status,
           amount_total=excluded.amount_total,
           event_created=excluded.event_created
         where pd_audit_passes.user_id=excluded.user_id and pd_audit_passes.event_created<=excluded.event_created`,
        [
          event.id,
          event.type,
          session.id,
          locked[0].user_id,
          customerId,
          paymentIntentId,
          priceId,
          session.amount_total,
          event.created,
        ],
      );
      return;
    }

    const subscription = await stripe.subscriptions.retrieve(subscriptionId!);
    const actualCustomer =
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    if (actualCustomer !== customerId) throw new Error("Stripe ownership mismatch");
    const item = subscription.items.data[0];
    const price = item?.price.id ?? "";
    const plan = planForPriceId(price, event.livemode);
    const end = item?.current_period_end;

    await sql.query(
      `with receipt as (
         insert into pd_stripe_events(event_id,event_type) values($1,$2) on conflict do nothing returning event_id
       )
       insert into pd_subscriptions(subscription_id,user_id,customer_id,price_id,plan,status,period_end,cancel_at_period_end,event_created)
       select $3,$4,$5,$6,$7,$8,$9,$10,$11 from receipt
       on conflict(subscription_id) do update set
         price_id=excluded.price_id,
         plan=excluded.plan,
         status=excluded.status,
         period_end=excluded.period_end,
         cancel_at_period_end=excluded.cancel_at_period_end,
         event_created=excluded.event_created,
         updated_at=now()
       where pd_subscriptions.user_id=excluded.user_id and pd_subscriptions.event_created<=excluded.event_created`,
      [
        event.id,
        event.type,
        subscription.id,
        locked[0].user_id,
        customerId,
        price,
        plan,
        subscription.status,
        end ? new Date(end * 1000) : null,
        subscription.cancel_at_period_end,
        event.created,
      ],
    );
  });
}
