-- Governance RLS A/B proof for Supabase staging.
-- Run only after all migrations, with psql ON_ERROR_STOP=1. Always rolls back.
begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  approver_a uuid := gen_random_uuid();
  org_a uuid := gen_random_uuid();
  org_b uuid := gen_random_uuid();
  approval_a uuid := gen_random_uuid();
  approval_b uuid := gen_random_uuid();
  affected integer;
begin
  insert into auth.users (
    instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
    raw_app_meta_data,raw_user_meta_data,created_at,updated_at
  ) values
    ('00000000-0000-0000-0000-000000000000',user_a,'authenticated','authenticated',
      'gov-a-'||user_a||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"Governance A"}',now(),now()),
    ('00000000-0000-0000-0000-000000000000',user_b,'authenticated','authenticated',
      'gov-b-'||user_b||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"Governance B"}',now(),now()),
    ('00000000-0000-0000-0000-000000000000',approver_a,'authenticated','authenticated',
      'gov-approver-'||approver_a||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"Governance Approver"}',now(),now());

  insert into public.organizations (id,name,slug,owner_id) values
    (org_a,'Governance A','gov-a-'||substr(org_a::text,1,8),user_a),
    (org_b,'Governance B','gov-b-'||substr(org_b::text,1,8),user_b);
  insert into public.organization_members (organization_id,user_id,role,status) values
    (org_a,user_a,'operator','active'),
    (org_a,approver_a,'manager','active'),
    (org_b,user_b,'owner','active');

  insert into public.agent_action_approvals (
    id,organization_id,agent_id,action,risk,requested_by,payload_hash,
    estimated_cost_cents,expires_at
  ) values
    (approval_a,org_a,'follow-up-agent','whatsapp_follow_up_simulated','high',user_a,'hash-a',5,now()+interval '1 hour'),
    (approval_b,org_b,'follow-up-agent','whatsapp_follow_up_simulated','high',user_b,'hash-b',5,now()+interval '1 hour');
  insert into public.agent_cost_ledger (
    organization_id,agent_id,action,cost_cents,idempotency_key
  ) values
    (org_a,'follow-up-agent','whatsapp_follow_up_simulated',5,'gov-a-'||approval_a),
    (org_b,'follow-up-agent','whatsapp_follow_up_simulated',5,'gov-b-'||approval_b);

  perform set_config('request.jwt.claim.sub',user_a::text,true);
  set local role authenticated;

  if (select count(*) from public.agent_action_approvals where organization_id=org_a) <> 1 then
    raise exception 'member A cannot read own approval';
  end if;
  if (select count(*) from public.agent_action_approvals where organization_id=org_b) <> 0 then
    raise exception 'RLS allowed approval read from organization B';
  end if;
  if (select count(*) from public.agent_cost_ledger where organization_id=org_b) <> 0 then
    raise exception 'RLS allowed cost ledger read from organization B';
  end if;

  begin
    insert into public.agent_action_approvals (
      organization_id,agent_id,action,risk,requested_by,payload_hash,expires_at
    ) values (org_b,'agent','forged','high',user_a,'forged',now()+interval '1 hour');
    raise exception 'cross-tenant approval insert was accepted';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.agent_cost_ledger (
      organization_id,agent_id,action,cost_cents,idempotency_key
    ) values (org_b,'agent','forged',1,'forged-'||org_b);
    raise exception 'cross-tenant cost insert was accepted';
  exception when insufficient_privilege then null;
  end;

  update public.agent_action_approvals
  set status='approved',approved_by=user_a
  where id=approval_a;
  get diagnostics affected=row_count;
  if affected <> 0 then
    raise exception 'requester approved own action';
  end if;
  reset role;

  perform set_config('request.jwt.claim.sub',approver_a::text,true);
  set local role authenticated;
  update public.agent_action_approvals
  set status='approved',approved_by=approver_a
  where id=approval_a;
  get diagnostics affected=row_count;
  if affected <> 1 then
    raise exception 'different manager could not approve organization A action';
  end if;

  begin
    update public.agent_action_approvals set organization_id=org_b where id=approval_a;
    raise exception 'approval organization was changed';
  exception when insufficient_privilege then null;
  end;

  update public.agent_action_approvals
  set status='approved',approved_by=approver_a
  where id=approval_b;
  get diagnostics affected=row_count;
  if affected <> 0 then
    raise exception 'manager A approved organization B action';
  end if;
  reset role;
end;
$$;

rollback;
