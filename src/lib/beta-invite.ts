import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Redeem a friends-beta invite code from `?invite=CODE` or `/join/CODE`.
 * Validates against BETA_INVITE_CODE server-side, sets the HTTP-only invite
 * cookie, and activates VIP immediately when the caller is already signed in.
 */
export const redeemBetaInvite = createServerFn({ method: "POST" })
  .validator(z.object({ code: z.string().trim().min(1).max(200) }))
  .handler(async ({ data }) => {
    const { redeemInvite } = await import("./beta-invite.server");
    return redeemInvite(data.code);
  });
