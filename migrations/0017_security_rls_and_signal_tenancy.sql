-- Security hardening & per-user tenant isolation:
-- 1. Enable deny-by-default RLS on public.automation_runs and revoke public/client privileges.
-- 2. Add per-user user_id tenancy column to public.agent_signals and backfill existing rows.

alter table if exists public.automation_runs enable row level security;

revoke all on table public.automation_runs from public;

do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.automation_runs from %I', r);
    end if;
  end loop;
end $$;

alter table if exists public.agent_signals
  add column if not exists user_id text;

update public.agent_signals
set user_id = coalesce(converted_by, reviewed_by)
where user_id is null
  and coalesce(converted_by, reviewed_by) is not null;

create index if not exists agent_signals_user_fit_received_idx
  on public.agent_signals (user_id, fit_score desc, received_at desc);
