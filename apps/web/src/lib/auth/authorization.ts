import { redirect } from 'next/navigation';

import { can, isOrganizationRole, type Permission } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect('/entrar');
  return { supabase, user: data.user };
}

export async function requireOrganization(slug: string, permission: Permission) {
  const { supabase, user } = await requireUser();
  const { data: organization } = await supabase
    .from('organizations')
    .select('id, name, slug, logo_path, segment, status, owner_id, created_at')
    .eq('slug', slug)
    .single();

  if (!organization) redirect('/acesso-negado');

  const { data: membership } = await supabase
    .from('organization_members')
    .select('role, status')
    .eq('organization_id', organization.id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single();

  if (!membership || !isOrganizationRole(membership.role) || !can(membership.role, permission)) {
    redirect('/acesso-negado');
  }

  return { supabase, user, organization, role: membership.role };
}
