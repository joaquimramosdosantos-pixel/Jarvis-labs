import { notFound } from 'next/navigation';

import { AgentForm } from '@/components/app-forms';
import { requireOrganization } from '@/lib/auth/authorization';

export default async function EditAgentPage({
  params,
}: {
  params: Promise<{ slug: string; agentId: string }>;
}) {
  const { slug, agentId } = await params;
  const { supabase, organization } = await requireOrganization(slug, 'agents:update');
  const { data: agent } = await supabase
    .from('agents')
    .select('id, name, description, purpose, provider, model, system_instructions')
    .eq('id', agentId)
    .eq('organization_id', organization.id)
    .single();
  if (!agent) notFound();
  return (
    <div className="max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">Agentes</p>
      <h1 className="mt-3 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Editar {agent.name}
      </h1>
      <div className="surface mt-8 p-6 sm:p-8">
        <AgentForm slug={slug} agent={agent} />
      </div>
    </div>
  );
}
