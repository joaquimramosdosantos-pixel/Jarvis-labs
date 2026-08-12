import { redirect } from 'next/navigation';

import { requireUser } from '@/lib/auth/authorization';

export default async function AppIndexPage() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from('organization_members')
    .select('organizations(slug)')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .limit(1);
  const organization = data?.[0]?.organizations as unknown as { slug: string } | null | undefined;
  redirect(organization?.slug ? `/app/${organization.slug}` : '/app/nova-organizacao');
}
