-- Teste comportamental para `supabase test db` em um banco local já semeado.
-- Verifica que a barreira estrutural rejeita relações entre organizações mesmo
-- se uma política de aplicação for contornada acidentalmente.
begin;

do $$
declare
  org_a uuid := gen_random_uuid();
  org_b uuid := gen_random_uuid();
  company_b uuid := gen_random_uuid();
  actor uuid;
begin
  select id into actor from public.profiles limit 1;
  if actor is null then raise exception 'o teste requer ao menos um perfil local'; end if;

  insert into public.organizations (id, name, slug, owner_id) values
    (org_a, 'CRM RLS A', 'crm-rls-a-' || substr(org_a::text, 1, 8), actor),
    (org_b, 'CRM RLS B', 'crm-rls-b-' || substr(org_b::text, 1, 8), actor);

  insert into public.crm_companies (id, organization_id, legal_name, created_by, updated_by)
  values (company_b, org_b, 'Empresa B', actor, actor);

  begin
    insert into public.crm_contacts (organization_id, full_name, company_id, created_by, updated_by)
    values (org_a, 'Contato cruzado', company_b, actor, actor);
    raise exception 'isolamento multiempresa não foi aplicado';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

rollback;
