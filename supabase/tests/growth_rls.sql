-- Growth Engine RLS A/B proof for Supabase staging. Always rolls back.
begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  org_a uuid := gen_random_uuid();
  org_b uuid := gen_random_uuid();
  lead_a uuid := gen_random_uuid();
  lead_b uuid := gen_random_uuid();
  task_a uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
    raw_app_meta_data,raw_user_meta_data,created_at,updated_at
  ) values
    ('00000000-0000-0000-0000-000000000000',user_a,'authenticated','authenticated',
      'growth-a-'||user_a||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"Growth A"}',now(),now()),
    ('00000000-0000-0000-0000-000000000000',user_b,'authenticated','authenticated',
      'growth-b-'||user_b||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"Growth B"}',now(),now());

  insert into public.organizations (id,name,slug,owner_id) values
    (org_a,'Growth A','growth-a-'||substr(org_a::text,1,8),user_a),
    (org_b,'Growth B','growth-b-'||substr(org_b::text,1,8),user_b);
  insert into public.organization_members (organization_id,user_id,role,status) values
    (org_a,user_a,'owner','active'),
    (org_b,user_b,'owner','active');
  insert into public.growth_leads (id,organization_id,name) values
    (lead_a,org_a,'Lead A'), (lead_b,org_b,'Lead B');
  insert into public.growth_agent_tasks (
    id,organization_id,agent_role,task_type,idempotency_key,requested_by
  ) values (task_a,org_a,'lead-qualifier','qualify','growth-a-task',user_a);
  insert into public.growth_agent_logs (
    organization_id,task_id,agent_role,event,idempotency_key
  ) values (org_a,task_a,'lead-qualifier','completed','growth-a-log');

  perform set_config('request.jwt.claim.sub',user_a::text,true);
  set local role authenticated;

  if (select count(*) from public.growth_leads where organization_id=org_a) <> 1 then
    raise exception 'member A cannot read own Growth lead';
  end if;
  if (select count(*) from public.growth_leads where organization_id=org_b) <> 0 then
    raise exception 'RLS allowed Growth lead read from organization B';
  end if;
  if (select count(*) from public.growth_agent_logs where organization_id=org_a) <> 1 then
    raise exception 'member A cannot read own Growth log';
  end if;

  begin
    insert into public.growth_lead_interactions (organization_id,lead_id,channel,direction)
    values (org_a,lead_b,'system','outbound');
    raise exception 'composite FK allowed child A to point at lead B';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.growth_agent_logs (
      organization_id,agent_role,event,idempotency_key
    ) values (org_b,'lead-qualifier','forged','forged-log');
    raise exception 'cross-tenant Growth log insert was accepted';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.growth_leads (organization_id,name) values (null,'No tenant');
    raise exception 'Growth lead without organization was accepted';
  exception when not_null_violation or insufficient_privilege then null;
  end;
  reset role;
end;
$$;

rollback;
