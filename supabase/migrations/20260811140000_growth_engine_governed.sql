-- Jarvis Growth Engine integrated into Jarvis Core.
-- Every business row belongs to exactly one organization. Child rows carry
-- organization_id and composite FKs so a child cannot point at another
-- tenant's parent. External providers remain disconnected until staging.

alter table public.agent_action_approvals
  add constraint agent_action_approvals_id_org_unique unique (id, organization_id);

create table public.growth_campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  objective text,
  channels text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','active','paused','completed')),
  start_date date,
  end_date date,
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  external_account_organization_id uuid references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  check (external_account_organization_id is null or external_account_organization_id = organization_id)
);

create table public.growth_content_calendar (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null,
  scheduled_date timestamptz not null,
  channel text not null,
  content_type text not null check (content_type in ('post','story','video','ad','email')),
  content_brief text,
  generated_content jsonb,
  status text not null default 'planned' check (status in ('planned','in_progress','published','scheduled','failed')),
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (campaign_id, organization_id)
    references public.growth_campaigns(id, organization_id) on delete cascade
);

create table public.growth_content_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  content_calendar_id uuid not null,
  asset_type text check (asset_type in ('text','image','video')),
  asset_url text,
  asset_text text,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (content_calendar_id, organization_id)
    references public.growth_content_calendar(id, organization_id) on delete cascade
);

create table public.growth_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text,
  email text,
  phone text,
  source text check (source in ('form','whatsapp','instagram','facebook','referral','other')),
  consent_granted boolean not null default false,
  consent_source text,
  consent_captured_at timestamptz,
  consent_purpose text,
  opted_out_at timestamptz,
  score integer not null default 0 check (score between 0 and 100),
  score_tier text not null default 'cold' check (score_tier in ('cold','warm','hot')),
  pipeline_stage text not null default 'new' check (
    pipeline_stage in ('new','qualifying','qualified','demo','proposal','negotiation','won','lost')
  ),
  assigned_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  check (
    not consent_granted
    or (consent_source is not null and consent_captured_at is not null and consent_purpose is not null)
  )
);

create table public.growth_lead_interactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null,
  channel text check (channel in ('email','whatsapp','call','system')),
  direction text check (direction in ('inbound','outbound')),
  message text,
  agent text,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, idempotency_key),
  foreign key (lead_id, organization_id)
    references public.growth_leads(id, organization_id) on delete cascade
);

create table public.growth_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null,
  plan_name text,
  price_cents bigint check (price_cents is null or price_cents >= 0),
  payment_link text,
  status text not null default 'draft' check (status in ('draft','sent','viewed','accepted','rejected','expired')),
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (lead_id, organization_id)
    references public.growth_leads(id, organization_id) on delete cascade
);

create table public.growth_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  proposal_id uuid,
  lead_id uuid not null,
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  gateway text check (gateway in ('stripe','asaas','paypal')),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (lead_id, organization_id)
    references public.growth_leads(id, organization_id) on delete cascade,
  foreign key (proposal_id, organization_id)
    references public.growth_proposals(id, organization_id) on delete set null
);

create table public.growth_agent_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_role text not null,
  task_type text not null,
  input jsonb,
  output jsonb,
  status text not null default 'queued' check (
    status in ('queued','running','completed','blocked','needs_human_approval','failed')
  ),
  risk text not null default 'medium' check (risk in ('low','medium','high','financial')),
  estimated_cost_cents integer not null default 0 check (estimated_cost_cents >= 0),
  actual_cost_cents integer check (actual_cost_cents is null or actual_cost_cents >= 0),
  idempotency_key text not null,
  requested_by uuid not null,
  approved_by uuid,
  approval_id uuid,
  attempts integer not null default 0 check (attempts >= 0),
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (id, organization_id),
  unique (organization_id, idempotency_key),
  check (approved_by is null or approved_by <> requested_by),
  foreign key (approval_id, organization_id)
    references public.agent_action_approvals(id, organization_id) on delete set null
);

create table public.growth_agent_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  task_id uuid,
  agent_role text not null,
  event text not null,
  cost_cents integer not null default 0 check (cost_cents >= 0),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (task_id, organization_id)
    references public.growth_agent_tasks(id, organization_id) on delete cascade
);

create table public.growth_campaign_metrics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null,
  date date not null,
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  leads_generated bigint not null default 0 check (leads_generated >= 0),
  spend_cents bigint not null default 0 check (spend_cents >= 0),
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, campaign_id, date),
  foreign key (campaign_id, organization_id)
    references public.growth_campaigns(id, organization_id) on delete cascade
);

create table public.growth_sales_metrics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  date date not null,
  leads_count bigint not null default 0 check (leads_count >= 0),
  qualified_count bigint not null default 0 check (qualified_count >= 0),
  won_count bigint not null default 0 check (won_count >= 0),
  revenue_cents bigint not null default 0 check (revenue_cents >= 0),
  cac_cents bigint check (cac_cents is null or cac_cents >= 0),
  ltv_cents bigint check (ltv_cents is null or ltv_cents >= 0),
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, date)
);

create index growth_campaigns_org_idx on public.growth_campaigns(organization_id);
create index growth_leads_org_stage_idx on public.growth_leads(organization_id, pipeline_stage);
create index growth_agent_tasks_org_status_idx on public.growth_agent_tasks(organization_id, status, created_at);
create index growth_agent_logs_org_created_idx on public.growth_agent_logs(organization_id, created_at desc);
create index growth_campaign_metrics_org_date_idx on public.growth_campaign_metrics(organization_id, date);
create index growth_sales_metrics_org_date_idx on public.growth_sales_metrics(organization_id, date);

alter table public.growth_campaigns enable row level security;
alter table public.growth_campaigns force row level security;
alter table public.growth_content_calendar enable row level security;
alter table public.growth_content_calendar force row level security;
alter table public.growth_content_assets enable row level security;
alter table public.growth_content_assets force row level security;
alter table public.growth_leads enable row level security;
alter table public.growth_leads force row level security;
alter table public.growth_lead_interactions enable row level security;
alter table public.growth_lead_interactions force row level security;
alter table public.growth_proposals enable row level security;
alter table public.growth_proposals force row level security;
alter table public.growth_payments enable row level security;
alter table public.growth_payments force row level security;
alter table public.growth_agent_tasks enable row level security;
alter table public.growth_agent_tasks force row level security;
alter table public.growth_agent_logs enable row level security;
alter table public.growth_agent_logs force row level security;
alter table public.growth_campaign_metrics enable row level security;
alter table public.growth_campaign_metrics force row level security;
alter table public.growth_sales_metrics enable row level security;
alter table public.growth_sales_metrics force row level security;

revoke all on table public.growth_campaigns from public, anon;
revoke all on table public.growth_content_calendar from public, anon;
revoke all on table public.growth_content_assets from public, anon;
revoke all on table public.growth_leads from public, anon;
revoke all on table public.growth_lead_interactions from public, anon;
revoke all on table public.growth_proposals from public, anon;
revoke all on table public.growth_payments from public, anon;
revoke all on table public.growth_agent_tasks from public, anon;
revoke all on table public.growth_agent_logs from public, anon;
revoke all on table public.growth_campaign_metrics from public, anon;
revoke all on table public.growth_sales_metrics from public, anon;

grant select, insert, update, delete on table public.growth_campaigns to authenticated;
grant select, insert, update, delete on table public.growth_content_calendar to authenticated;
grant select, insert, update, delete on table public.growth_content_assets to authenticated;
grant select, insert, update, delete on table public.growth_leads to authenticated;
grant select, insert, update, delete on table public.growth_lead_interactions to authenticated;
grant select, insert, update, delete on table public.growth_proposals to authenticated;
grant select, insert, update, delete on table public.growth_payments to authenticated;
grant select, insert, update on table public.growth_agent_tasks to authenticated;
grant select, insert on table public.growth_agent_logs to authenticated;
grant select, insert, update, delete on table public.growth_campaign_metrics to authenticated;
grant select, insert, update, delete on table public.growth_sales_metrics to authenticated;

create policy growth_campaigns_member on public.growth_campaigns
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_content_calendar_member on public.growth_content_calendar
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_content_assets_member on public.growth_content_assets
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_leads_member on public.growth_leads
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_lead_interactions_member on public.growth_lead_interactions
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_proposals_member on public.growth_proposals
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_payments_member on public.growth_payments
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_agent_tasks_member on public.growth_agent_tasks
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_agent_logs_select_member on public.growth_agent_logs
  for select to authenticated
  using (public.is_org_member(organization_id));
create policy growth_agent_logs_insert_member on public.growth_agent_logs
  for insert to authenticated
  with check (public.is_org_member(organization_id));
create policy growth_campaign_metrics_member on public.growth_campaign_metrics
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
create policy growth_sales_metrics_member on public.growth_sales_metrics
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
