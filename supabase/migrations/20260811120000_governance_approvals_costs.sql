-- Governance approvals and agent cost ledger. Additive migration for staging review.
create table if not exists public.agent_action_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id text not null,
  action text not null,
  risk text not null check (risk in ('low','medium','high','financial')),
  requested_by uuid not null,
  approved_by uuid,
  status text not null default 'pending' check (status in ('pending','approved','denied','expired','executed')),
  payload_hash text not null,
  estimated_cost_cents integer not null default 0 check (estimated_cost_cents >= 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  check (approved_by is null or approved_by <> requested_by)
);

create table if not exists public.agent_cost_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id text not null,
  action text not null,
  cost_cents integer not null check (cost_cents >= 0),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

alter table public.agent_action_approvals enable row level security;
alter table public.agent_cost_ledger enable row level security;

create policy agent_action_approvals_select_member
  on public.agent_action_approvals for select to authenticated
  using (public.is_org_member(organization_id));

create policy agent_action_approvals_insert_member
  on public.agent_action_approvals for insert to authenticated
  with check (public.is_org_member(organization_id) and requested_by = (select auth.uid()));

create policy agent_action_approvals_update_approver
  on public.agent_action_approvals for update to authenticated
  using (
    public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])
    and requested_by <> (select auth.uid())
    and expires_at > now()
  )
  with check (
    public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])
    and approved_by = (select auth.uid())
    and approved_by <> requested_by
  );

create policy agent_cost_ledger_select_manager
  on public.agent_cost_ledger for select to authenticated
  using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));

create policy agent_cost_ledger_insert_member
  on public.agent_cost_ledger for insert to authenticated
  with check (public.is_org_member(organization_id));
