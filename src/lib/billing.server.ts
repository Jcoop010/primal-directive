import Stripe from "stripe";
import { getSql } from "./db";
import { entitledPlan, LIVE_PRICES, type PaidPlan } from "./billing-policy";

export const APP_ORIGIN = "https://primal-directive-loose-ends-co.vercel.app";

export function billingConfiguration() {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  const live = /^(sk|rk)_live_/.test(key);
  const enabled =
    process.env.BILLING_ENABLED === "true" &&
    Boolean(key && process.env.STRIPE_WEBHOOK_SECRET) &&
    (!live || process.env.STRIPE_LIVE_VERIFIED === "true");
  return { enabled, live };
}

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Billing is not configured");
  return new Stripe(key, { maxNetworkRetries: 1, timeout: 10000 });
}

const LIVE_PRICE_ENV: Record<PaidPlan, string> = {
  audit_pass: "STRIPE_LIVE_AUDIT_PASS_PRICE_ID",
  tour_pro: "STRIPE_LIVE_TOUR_PRO_PRICE_ID",
  roster_command: "STRIPE_LIVE_ROSTER_COMMAND_PRICE_ID",
};

const TEST_PRICE_ENV: Record<PaidPlan, string> = {
  audit_pass: "STRIPE_TEST_AUDIT_PASS_PRICE_ID",
  tour_pro: "STRIPE_TEST_TOUR_PRO_PRICE_ID",
  roster_command: "STRIPE_TEST_ROSTER_COMMAND_PRICE_ID",
};

export function priceFor(plan: PaidPlan): string {
  if (billingConfiguration().live) {
    return process.env[LIVE_PRICE_ENV[plan]]?.trim() || LIVE_PRICES[plan];
  }
  const price = process.env[TEST_PRICE_ENV[plan]]?.trim();
  if (!price) throw new Error(`Stripe test price (${TEST_PRICE_ENV[plan]}) is not configured`);
  return price;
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
    amount_total: number;
    status: string;
    purchased_at: Date;
  }>(
    "select checkout_session_id,amount_total,status,purchased_at from pd_audit_passes where user_id=$1 order by purchased_at desc",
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
  if (state.plan === "free" || (rosterOnly && state.plan !== "roster_command")) {
    throw new Error(
      rosterOnly
        ? "Roster & Agency Command subscription required"
        : "Tour Audit Pass, Tour Manager Pro, or Roster Command access required",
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
      if (priceId !== priceFor("audit_pass") || session.payment_status !== "paid") return;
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
          session.amount_total ?? 29_900,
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
    const plan =
      price === priceFor("roster_command")
        ? "roster_command"
        : price === priceFor("tour_pro")
          ? "tour_pro"
          : "free";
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
