import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth/middleware";
import {
  createCheckoutSessionForUser,
  createPortalSessionForUser,
  getSubscriptionRow,
} from "./stripe.server";
import { getSql } from "./db";

const checkoutInput = z.object({
  tier: z.enum(["starter", "touring_pro"]),
  interval: z.enum(["month", "year"]),
});

/** Authenticated Checkout session → hosted Stripe URL. */
export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(checkoutInput)
  .handler(async ({ context, data }) =>
    createCheckoutSessionForUser(context.userId, data.tier, data.interval),
  );

/** Authenticated Customer Portal session. */
export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => createPortalSessionForUser(context.userId));

/** Current plan badge data (defaults to free / inactive). */
export const getSubscriptionStatus = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    return getSubscriptionRow(context.userId, sql);
  });
