-- Migration 0021: Record when a friends-beta VIP grant happened.
-- 0020 added user.is_vip; this adds the audit timestamp so VIP access is
-- traceable (which invite/session granted it and when). Additive only.

alter table if exists public."user"
  add column if not exists vip_granted_at timestamptz;

comment on column public."user".vip_granted_at is
  'First time friends-beta VIP access was granted to this account.';

-- Backfill accounts already marked VIP before this column existed.
update public."user"
set vip_granted_at = now()
where is_vip = true and vip_granted_at is null;
