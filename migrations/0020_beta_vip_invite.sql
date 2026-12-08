-- Migration 0020: Self-serve friends-beta VIP invites.
-- BETA_INVITE_CODE (server env) authorizes an HTTP-only invite cookie; once a
-- signed-in session presents that cookie the account is marked as VIP, which
-- bypasses requirePaid() alongside BETA_VIP_EMAILS. Additive only.

alter table if exists public."user"
  add column if not exists is_vip boolean not null default false;

comment on column public."user".is_vip is
  'Friends-beta VIP: full free access regardless of billing plan or pass.';
