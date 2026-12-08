-- Migration 0018: Show Settlement Leak Auditor, Square Merch Reconciliations,
-- 10-State Corridor Avails / Routing Runs, and High-Margin Stripe Tier Cutover
-- (audit_pass $299 one-time, tour_pro $199/mo, roster_command $599/mo).

-- 1. Widen pd_subscriptions plan constraint for tour_pro & roster_command (keep legacy values valid)
alter table if exists public.pd_subscriptions
  drop constraint if exists pd_subscriptions_plan_check;

alter table if exists public.pd_subscriptions
  add constraint pd_subscriptions_plan_check
  check (plan in ('tour_pro', 'roster_command', 'pro', 'studio', 'free'));

-- 2. One-time Tour Audit Pass ($299) entitlement & receipt ledger
create table if not exists public.pd_audit_passes (
  checkout_session_id text primary key,
  user_id text not null references public."user"(id) on delete cascade,
  customer_id text not null,
  payment_intent_id text,
  price_id text not null,
  amount_total integer not null check (amount_total >= 0),
  status text not null check (status in ('paid', 'refunded')),
  event_created bigint not null,
  purchased_at timestamptz not null default now()
);

create index if not exists pd_audit_passes_user_idx
  on public.pd_audit_passes (user_id, purchased_at desc);

alter table public.pd_audit_passes enable row level security;
revoke all on table public.pd_audit_passes from public;

-- 3. Durable Show Settlement Leak Audits & Square Merch Reconciliations
create table if not exists public.show_settlement_audits (
  id text primary key,
  user_id text not null references public."user"(id) on delete cascade,
  gig_id text not null,
  venue text not null,
  city text,
  show_date text,
  deal_formula text not null check (deal_formula in ('guarantee', 'door_split', 'versus_gross', 'versus_net', 'split_point')),
  deal_terms jsonb not null default '{}'::jsonb,
  settlement_actuals jsonb not null default '{}'::jsonb,
  merch_reconciliation jsonb not null default '{}'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  expected_payout numeric(12, 2) not null default 0,
  settled_payout numeric(12, 2) not null default 0,
  payout_variance numeric(12, 2) not null default 0,
  merch_variance numeric(12, 2) not null default 0,
  total_leak_amount numeric(12, 2) not null default 0,
  status text not null default 'draft' check (status in ('draft', 'verified', 'dispute_ready', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, gig_id)
);

create index if not exists show_settlement_audits_user_updated_idx
  on public.show_settlement_audits (user_id, updated_at desc);

alter table public.show_settlement_audits enable row level security;
revoke all on table public.show_settlement_audits from public;

-- 4. Corridor Venue Avails & Detour-Mile Routing Runs
create table if not exists public.corridor_routing_runs (
  id text primary key,
  user_id text references public."user"(id) on delete cascade,
  source_agent text not null default 'corridor-avails-scout',
  corridor text not null,
  anchor_prev_city text,
  anchor_prev_date text,
  anchor_next_city text,
  anchor_next_date text,
  venues_checked integer not null default 0 check (venues_checked >= 0),
  avails_found integer not null default 0 check (avails_found >= 0),
  results jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists corridor_routing_runs_user_created_idx
  on public.corridor_routing_runs (user_id, created_at desc);

alter table public.corridor_routing_runs enable row level security;
revoke all on table public.corridor_routing_runs from public;

-- 5. Optional JSONB columns on agent_signals for audit/detour metadata
alter table if exists public.agent_signals
  add column if not exists deal_terms jsonb,
  add column if not exists settlement_audit jsonb;

do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.pd_audit_passes from %I', r);
      execute format('revoke all on public.show_settlement_audits from %I', r);
      execute format('revoke all on public.corridor_routing_runs from %I', r);
    end if;
  end loop;
end $$;
