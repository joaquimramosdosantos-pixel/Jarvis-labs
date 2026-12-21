-- Governance hardening for staging review. Additive migration.
-- RLS policies alone do not grant table privileges in PostgreSQL.

revoke all on table public.agent_action_approvals from public, anon;
revoke all on table public.agent_cost_ledger from public, anon;

grant select, insert, update on table public.agent_action_approvals to authenticated;
grant select, insert on table public.agent_cost_ledger to authenticated;

create or replace function public.enforce_agent_approval_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.agent_id is distinct from old.agent_id
    or new.action is distinct from old.action
    or new.risk is distinct from old.risk
    or new.requested_by is distinct from old.requested_by
    or new.payload_hash is distinct from old.payload_hash
    or new.estimated_cost_cents is distinct from old.estimated_cost_cents
    or new.expires_at is distinct from old.expires_at
    or new.created_at is distinct from old.created_at then
    raise exception 'approval request fields are immutable' using errcode = '42501';
  end if;

  if old.status <> 'pending' and new.status is distinct from old.status then
    raise exception 'approval status is terminal' using errcode = '42501';
  end if;

  if new.status in ('approved', 'denied', 'executed')
    and (new.approved_by is null or new.approved_by = new.requested_by) then
    raise exception 'a different human approver is required' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists agent_action_approvals_immutable on public.agent_action_approvals;
create trigger agent_action_approvals_immutable
before update on public.agent_action_approvals
for each row execute function public.enforce_agent_approval_immutability();
