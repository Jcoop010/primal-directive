-- Phase 1 live Stripe billing: per-user subscription mirror for Checkout + Customer Portal.
-- Deny-by-default RLS (server uses privileged pg role; PostgREST/anon/authenticated get nothing).

create table if not exists public.user_subscriptions (
  user_id text primary key,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  subscription_tier text not null default 'free'
    check (subscription_tier in ('free', 'starter', 'touring_pro')),
  subscription_status text not null default 'inactive',
  billing_interval text check (billing_interval in ('month', 'year')),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists user_subscriptions_stripe_customer_id_idx
  on public.user_subscriptions (stripe_customer_id);

alter table public.user_subscriptions enable row level security;

revoke all on table public.user_subscriptions from public;

do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.user_subscriptions from %I', r);
    end if;
  end loop;
end $$;
