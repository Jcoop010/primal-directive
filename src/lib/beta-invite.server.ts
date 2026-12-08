import { createHash } from "node:crypto";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { getSql } from "./db";
import { isValidBetaInviteCode, normalizeInviteCode } from "./billing-policy";
import { getSessionUser } from "./auth/verify.server";

/**
 * Self-serve friends-beta VIP invites (server-only).
 *
 * Flow: a visitor opens `?invite=CODE` or `/join/CODE`. When CODE matches
 * BETA_INVITE_CODE we set an HTTP-only cookie holding a SHA-256 fingerprint
 * of the code (never the code itself, so rotating the code invalidates old
 * cookies). On any authenticated session that presents the cookie we mark
 * `"user".is_vip = true`, which bypasses requirePaid() alongside
 * BETA_VIP_EMAILS. With BETA_INVITE_CODE unset the whole flow is inert.
 */
export const BETA_INVITE_COOKIE = "pd_vip_invite";
/** Pre-rename cookie name; still honored so earlier invite links keep working. */
const LEGACY_BETA_INVITE_COOKIE = "pd_beta_invite";
const INVITE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 60;

function configuredInviteCode(): string {
  return process.env.BETA_INVITE_CODE?.trim() ?? "";
}

function inviteFingerprint(code: string): string {
  return createHash("sha256")
    .update(`pd-beta-invite:${normalizeInviteCode(code)}`)
    .digest("hex")
    .slice(0, 32);
}

/** Validate a submitted code and, when accepted, set the HTTP-only cookie. */
export function setInviteCookie(code: string): boolean {
  const expected = configuredInviteCode();
  if (!isValidBetaInviteCode(code, expected)) return false;
  setCookie(BETA_INVITE_COOKIE, inviteFingerprint(expected), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE_SECONDS,
  });
  return true;
}

/** Mark an account as VIP. Idempotent; keeps the first grant timestamp. */
export async function markVip(userId: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query<{ is_vip: boolean }>(
    'update "user" set is_vip = true, vip_granted_at = coalesce(vip_granted_at, now()) where id = $1 returning is_vip',
    [userId],
  );
  return Boolean(rows[0]?.is_vip);
}

/**
 * Session hook: if this request carries a valid invite cookie, mark the
 * signed-in account VIP. No-op when BETA_INVITE_CODE is unset or the cookie
 * is missing/stale.
 */
export async function redeemInviteForSession(userId: string): Promise<void> {
  const expected = configuredInviteCode();
  if (!expected) return;
  const cookie =
    getCookie(BETA_INVITE_COOKIE) ?? getCookie(LEGACY_BETA_INVITE_COOKIE);
  if (!cookie || cookie !== inviteFingerprint(expected)) return;
  await markVip(userId);
}

/**
 * Server-fn entry point for `?invite=CODE` and `/join/CODE`: store the
 * invite, and if the visitor is already signed in activate VIP immediately.
 */
export async function redeemInvite(
  code: string,
): Promise<{ accepted: boolean; signedIn: boolean; vip: boolean }> {
  if (!setInviteCookie(code)) return { accepted: false, signedIn: false, vip: false };
  const user = await getSessionUser();
  if (!user) return { accepted: true, signedIn: false, vip: false };
  return { accepted: true, signedIn: true, vip: await markVip(user.id) };
}
