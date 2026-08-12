'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type { FormState } from '@/app/(auth)/actions';
import { requireOrganization, requireUser } from '@/lib/auth/authorization';
import { agentSchema } from '@/lib/validation/agent';
import { organizationSchema } from '@/lib/validation/organization';

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? 'Revise os dados informados.';
}

export async function createOrganization(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = organizationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { supabase } = await requireUser();
  const { error } = await supabase.rpc('create_organization', {
    organization_name: parsed.data.name,
    organization_slug: parsed.data.slug,
    organization_segment: parsed.data.segment || null,
  });

  if (error) {
    if (error.code === '23505') return { error: 'Este endereço já está em uso.' };
    return { error: 'Não foi possível criar a organização.' };
  }

  redirect(`/app/${parsed.data.slug}`);
}

export async function updateOrganization(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = organizationSchema
    .pick({ name: true, segment: true })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { supabase, organization } = await requireOrganization(slug, 'organization:update');
  const { error } = await supabase
    .from('organizations')
    .update({
      name: parsed.data.name,
      segment: parsed.data.segment || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', organization.id);

  if (error) return { error: 'Não foi possível atualizar a organização.' };
  revalidatePath(`/app/${slug}`);
  return { success: 'Organização atualizada.' };
}

export async function createAgent(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = agentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { supabase, organization, user } = await requireOrganization(slug, 'agents:create');
  const { error } = await supabase.from('agents').insert({
    organization_id: organization.id,
    name: parsed.data.name,
    description: parsed.data.description || null,
    purpose: parsed.data.purpose,
    provider: parsed.data.provider || null,
    model: parsed.data.model || null,
    system_instructions: parsed.data.systemInstructions || null,
    created_by: user.id,
    updated_by: user.id,
  });

  if (error) return { error: 'Não foi possível criar o agente.' };
  revalidatePath(`/app/${slug}/agentes`);
  return { success: 'Agente cadastrado.' };
}

export async function updateAgent(
  slug: string,
  agentId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = agentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { supabase, organization, user } = await requireOrganization(slug, 'agents:update');
  const { error } = await supabase
    .from('agents')
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      purpose: parsed.data.purpose,
      provider: parsed.data.provider || null,
      model: parsed.data.model || null,
      system_instructions: parsed.data.systemInstructions || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', agentId)
    .eq('organization_id', organization.id);

  if (error) return { error: 'Não foi possível atualizar o agente.' };
  revalidatePath(`/app/${slug}/agentes`);
  return { success: 'Agente atualizado.' };
}

export async function disableAgent(slug: string, formData: FormData) {
  const agentId = formData.get('agentId');
  if (typeof agentId !== 'string') return;

  const { supabase, organization, user } = await requireOrganization(slug, 'agents:disable');
  await supabase
    .from('agents')
    .update({
      status: 'inactive',
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', agentId)
    .eq('organization_id', organization.id);
  revalidatePath(`/app/${slug}/agentes`);
}
