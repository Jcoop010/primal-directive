import Stripe from "stripe";
import type { Sql } from "./db.ts";

async function resolveSql(provided?: Sql): Promise<Sql> {
  if (provided) return provided;
  const { getSql } = await import("./db.ts");
  return getSql();
}

export const APP_ORIGIN = "https://primal-directive-loose-ends-co.vercel.app";

export type PaidTier = "starter" | "touring_pro";
export type SubscriptionTier = "free" | PaidTier;
export type BillingInterval = "month" | "year";

export type SubscriptionStatusView = {
  tier: SubscriptionTier;
  status: string;
  interval: BillingInterval | null;
  currentPeriodEnd: string | null;
};

type PriceMeta = { tier: PaidTier; interval: BillingInterval };

const PRICE_ENV: Record<string, PriceMeta> = {
  STRIPE_PRICE_STARTER_MONTHLY: { tier: "starter", interval: "month" },
  STRIPE_PRICE_STARTER_ANNUAL: { tier: "starter", interval: "year" },
  STRIPE_PRICE_PRO_MONTHLY: { tier: "touring_pro", interval: "month" },
  STRIPE_PRICE_PRO_ANNUAL: { tier: "touring_pro", interval: "year" },
};

let stripeSingleton: Stripe | null = null;

/** Lazy Stripe client from STRIPE_SECRET_KEY (server-only). */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe is not configured");
  stripeSingleton ??= new Stripe(key, { maxNetworkRetries: 1, timeout: 10000 });
  return stripeSingleton;
}

/** Reset cached client (tests). */
export function resetStripeClientForTests() {
  stripeSingleton = null;
}

export function priceCatalogFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Map<string, PriceMeta> {
  const map = new Map<string, PriceMeta>();
  for (const [envKey, meta] of Object.entries(PRICE_ENV)) {
    const priceId = env[envKey]?.trim();
    if (priceId) map.set(priceId, meta);
  }
  return map;
}

export function resolvePriceId(
  tier: PaidTier,
  interval: BillingInterval,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const entry = Object.entries(PRICE_ENV).find(
    ([, meta]) => meta.tier === tier && meta.interval === interval,
  );
  if (!entry) throw new Error("Unknown price mapping");
  const priceId = env[entry[0]]?.trim();
  if (!priceId) throw new Error(`Missing ${entry[0]}`);
  return priceId;
}

export function metaForPriceId(
  priceId: string,
  env: NodeJS.ProcessEnv = process.env,
): PriceMeta | null {
  return priceCatalogFromEnv(env).get(priceId) ?? null;
}

function subscriptionPeriodEnd(subscription: Stripe.Subscription): number | null {
  const top = (subscription as Stripe.Subscription & { current_period_end?: number })
    .current_period_end;
  if (typeof top === "number") return top;
  const itemEnd = (
    subscription.items.data[0] as Stripe.SubscriptionItem & {
      current_period_end?: number;
    }
  )?.current_period_end;
  return typeof itemEnd === "number" ? itemEnd : null;
}

export async function getSubscriptionRow(
  userId: string,
  sql: Sql,
): Promise<SubscriptionStatusView> {
  const rows = await sql.query<{
    subscription_tier: string;
    subscription_status: string;
    billing_interval: string | null;
    current_period_end: Date | string | null;
  }>(
    `select subscription_tier, subscription_status, billing_interval, current_period_end
     from public.user_subscriptions where user_id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) {
    return { tier: "free", status: "inactive", interval: null, currentPeriodEnd: null };
  }
  const interval =
    row.billing_interval === "month" || row.billing_interval === "year"
      ? row.billing_interval
      : null;
  const tier =
    row.subscription_tier === "starter" || row.subscription_tier === "touring_pro"
      ? row.subscription_tier
      : "free";
  const end = row.current_period_end
    ? new Date(row.current_period_end).toISOString()
    : null;
  return {
    tier,
    status: row.subscription_status || "inactive",
    interval,
    currentPeriodEnd: end,
  };
}

export async function ensureStripeCustomerId(
  userId: string,
  sql: Sql,
  stripe: Stripe = getStripe(),
): Promise<string> {
  const existing = await sql.query<{ stripe_customer_id: string | null }>(
    `select stripe_customer_id from public.user_subscriptions where user_id = $1`,
    [userId],
  );
  const current = existing[0]?.stripe_customer_id;
  if (current) return current;

  const customer = await stripe.customers.create(
    { metadata: { userId } },
    { idempotencyKey: `pd-live-customer-${userId}` },
  );

  await sql.query(
    `insert into public.user_subscriptions (user_id, stripe_customer_id, subscription_tier, subscription_status)
     values ($1, $2, 'free', 'inactive')
     on conflict (user_id) do update
       set stripe_customer_id = coalesce(public.user_subscriptions.stripe_customer_id, excluded.stripe_customer_id),
           updated_at = now()`,
    [userId, customer.id],
  );

  const confirmed = await sql.query<{ stripe_customer_id: string }>(
    `select stripe_customer_id from public.user_subscriptions where user_id = $1`,
    [userId],
  );
  const id = confirmed[0]?.stripe_customer_id;
  if (!id) throw new Error("Failed to persist Stripe customer");
  return id;
}

async function upsertSubscriptionState(
  sql: Sql,
  input: {
    userId: string;
    stripeCustomerId: string;
    stripeSubscriptionId: string | null;
    tier: SubscriptionTier;
    status: string;
    interval: BillingInterval | null;
    currentPeriodEnd: number | null;
  },
) {
  await sql.query(
    `insert into public.user_subscriptions (
       user_id, stripe_customer_id, stripe_subscription_id,
       subscription_tier, subscription_status, billing_interval, current_period_end, updated_at
     ) values ($1, $2, $3, $4, $5, $6, $7, now())
     on conflict (user_id) do update set
       stripe_customer_id = excluded.stripe_customer_id,
       stripe_subscription_id = excluded.stripe_subscription_id,
       subscription_tier = excluded.subscription_tier,
       subscription_status = excluded.subscription_status,
       billing_interval = excluded.billing_interval,
       current_period_end = excluded.current_period_end,
       updated_at = now()`,
    [
      input.userId,
      input.stripeCustomerId,
      input.stripeSubscriptionId,
      input.tier,
      input.status,
      input.interval,
      input.currentPeriodEnd ? new Date(input.currentPeriodEnd * 1000) : null,
    ],
  );
}

async function resolveUserIdForCustomer(
  sql: Sql,
  customerId: string,
  fallbackUserId?: string | null,
): Promise<string | null> {
  const byCustomer = await sql.query<{ user_id: string }>(
    `select user_id from public.user_subscriptions where stripe_customer_id = $1`,
    [customerId],
  );
  if (byCustomer[0]?.user_id) return byCustomer[0].user_id;
  if (fallbackUserId) return fallbackUserId;
  return null;
}

function customerIdOf(value: string | Stripe.Customer | Stripe.DeletedCustomer | null): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * Deterministic webhook processor for Checkout + subscription lifecycle events.
 * Injectable `sql` / `stripe` for PGlite unit tests.
 */
export async function processStripeWebhookEvent(
  event: Stripe.Event,
  options: { sql?: Sql; stripe?: Stripe; env?: NodeJS.ProcessEnv } = {},
): Promise<{ handled: boolean }> {
  const sql = await resolveSql(options.sql);
  const stripe = options.stripe ?? getStripe();
  const env = options.env ?? process.env;

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription") return { handled: false };
    const userId =
      session.client_reference_id ||
      session.metadata?.userId ||
      null;
    const customerId = customerIdOf(session.customer);
    const subscriptionRef = session.subscription;
    const subscriptionId =
      typeof subscriptionRef === "string" ? subscriptionRef : subscriptionRef?.id;
    if (!userId || !customerId || !subscriptionId) return { handled: false };

    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const priceId = subscription.items.data[0]?.price.id ?? "";
    const meta = metaForPriceId(priceId, env);
    await upsertSubscriptionState(sql, {
      userId,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      tier: meta?.tier ?? "free",
      status: subscription.status,
      interval: meta?.interval ?? null,
      currentPeriodEnd: subscriptionPeriodEnd(subscription),
    });
    return { handled: true };
  }

  if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const subscription = event.data.object as Stripe.Subscription;
    const customerId = customerIdOf(subscription.customer);
    if (!customerId) return { handled: false };

    const userId = await resolveUserIdForCustomer(
      sql,
      customerId,
      subscription.metadata?.userId ?? null,
    );
    if (!userId) return { handled: false };

    if (event.type === "customer.subscription.deleted") {
      await upsertSubscriptionState(sql, {
        userId,
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscription.id,
        tier: "free",
        status: "canceled",
        interval: null,
        currentPeriodEnd: subscriptionPeriodEnd(subscription),
      });
      return { handled: true };
    }

    const priceId = subscription.items.data[0]?.price.id ?? "";
    const meta = metaForPriceId(priceId, env);
    await upsertSubscriptionState(sql, {
      userId,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      tier: meta?.tier ?? "free",
      status: subscription.status,
      interval: meta?.interval ?? null,
      currentPeriodEnd: subscriptionPeriodEnd(subscription),
    });
    return { handled: true };
  }

  return { handled: false };
}

/** Verify signature and process. Returns Response-ready result for the webhook route. */
export async function handleStripeWebhookRequest(
  request: Request,
  options: { sql?: Sql; stripe?: Stripe; env?: NodeJS.ProcessEnv } = {},
): Promise<Response> {
  const env = options.env ?? process.env;
  const secret = env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) return new Response("Billing unavailable", { status: 503 });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1_000_000) return new Response("Payload too large", { status: 413 });

  const raw = await request.text();
  if (raw.length > 1_000_000) return new Response("Payload too large", { status: 413 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Invalid signature", { status: 400 });

  const stripe = options.stripe ?? getStripe();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret, 300);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    await processStripeWebhookEvent(event, { sql: options.sql, stripe, env });
    return Response.json({ received: true });
  } catch {
    console.error("[stripe] webhook processing failed", {
      eventId: event.id,
      eventType: event.type,
    });
    return new Response("Webhook processing failed", { status: 500 });
  }
}

export async function createCheckoutSessionForUser(
  userId: string,
  tier: PaidTier,
  interval: BillingInterval,
  options: { sql?: Sql; stripe?: Stripe; env?: NodeJS.ProcessEnv } = {},
): Promise<{ url: string }> {
  const sql = await resolveSql(options.sql);
  const stripe = options.stripe ?? getStripe();
  const env = options.env ?? process.env;
  const priceId = resolvePriceId(tier, interval, env);
  const customerId = await ensureStripeCustomerId(userId, sql, stripe);

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: userId,
    metadata: { userId },
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${APP_ORIGIN}/account?checkout=success`,
    cancel_url: `${APP_ORIGIN}/pricing`,
    subscription_data: { metadata: { userId } },
  });

  if (!session.url || new URL(session.url).hostname !== "checkout.stripe.com") {
    throw new Error("Invalid checkout URL");
  }
  return { url: session.url };
}

export async function createPortalSessionForUser(
  userId: string,
  options: { sql?: Sql; stripe?: Stripe } = {},
): Promise<{ url: string }> {
  const sql = await resolveSql(options.sql);
  const stripe = options.stripe ?? getStripe();
  const rows = await sql.query<{ stripe_customer_id: string | null }>(
    `select stripe_customer_id from public.user_subscriptions where user_id = $1`,
    [userId],
  );
  const customerId = rows[0]?.stripe_customer_id;
  if (!customerId) throw new Error("No billing account yet");

  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${APP_ORIGIN}/account`,
  });
  if (new URL(session.url).hostname !== "billing.stripe.com") {
    throw new Error("Invalid billing portal URL");
  }
  return { url: session.url };
}
