-- Migration 0019: Off-Season Vault ($19/mo) retention tier.
-- Widen the pd_subscriptions plan check so the recurring Off-Season Vault
-- subscription can be recorded alongside tour_pro & roster_command.
-- One-time passes (weekend_pass $49 / audit_pass $299) are receipts in
-- pd_audit_passes and never land in pd_subscriptions, so they need no
-- plan-check change. Legacy values (pro, studio, free) stay valid.

alter table if exists public.pd_subscriptions
  drop constraint if exists pd_subscriptions_plan_check;

alter table if exists public.pd_subscriptions
  add constraint pd_subscriptions_plan_check
  check (plan in ('tour_pro', 'roster_command', 'off_season_vault', 'pro', 'studio', 'free'));
