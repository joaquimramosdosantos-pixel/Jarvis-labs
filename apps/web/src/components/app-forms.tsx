'use client';

import { useActionState } from 'react';

import type { FormState } from '@/app/(auth)/actions';
import {
  createAgent,
  createOrganization,
  updateAgent,
  updateOrganization,
} from '@/app/app/actions';
import { Button, Field, Input, StatusMessage, Textarea } from '@/components/ui';

const initialState: FormState = {};

export function OrganizationForm() {
  const [state, action, pending] = useActionState(createOrganization, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Nome da empresa">
        <Input name="name" required maxLength={120} />
      </Field>
      <Field label="Endereço da empresa" hint="Exemplo: minha-empresa">
        <Input
          name="slug"
          required
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          minLength={3}
          maxLength={48}
        />
      </Field>
      <Field label="Segmento (opcional)">
        <Input name="segment" maxLength={100} />
      </Field>
      <StatusMessage error={state.error} />
      <Button disabled={pending}>{pending ? 'Criando…' : 'Criar organização'}</Button>
    </form>
  );
}

export function OrganizationSettingsForm({
  slug,
  name,
  segment,
}: {
  slug: string;
  name: string;
  segment: string | null;
}) {
  const actionWithSlug = updateOrganization.bind(null, slug);
  const [state, action, pending] = useActionState(actionWithSlug, initialState);
  return (
    <form action={action} className="grid max-w-xl gap-5">
      <Field label="Nome da empresa">
        <Input name="name" defaultValue={name} required maxLength={120} />
      </Field>
      <Field label="Segmento">
        <Input name="segment" defaultValue={segment ?? ''} maxLength={100} />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button className="sm:justify-self-start" disabled={pending}>
        {pending ? 'Salvando…' : 'Salvar alterações'}
      </Button>
    </form>
  );
}

type AgentData = {
  id?: string;
  name?: string;
  description?: string | null;
  purpose?: string;
  provider?: string | null;
  model?: string | null;
  system_instructions?: string | null;
};

export function AgentForm({ slug, agent = {} }: { slug: string; agent?: AgentData }) {
  const actionWithContext = agent.id
    ? updateAgent.bind(null, slug, agent.id)
    : createAgent.bind(null, slug);
  const [state, action, pending] = useActionState(actionWithContext, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Nome">
        <Input name="name" defaultValue={agent.name} required maxLength={100} />
      </Field>
      <Field label="Finalidade">
        <Input
          name="purpose"
          defaultValue={agent.purpose}
          required
          maxLength={200}
          placeholder="Ex.: qualificar oportunidades comerciais"
        />
      </Field>
      <Field label="Descrição">
        <Textarea name="description" defaultValue={agent.description ?? ''} maxLength={500} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Provedor (opcional)">
          <Input
            name="provider"
            defaultValue={agent.provider ?? ''}
            maxLength={60}
            placeholder="Ainda não conectado"
          />
        </Field>
        <Field label="Modelo (opcional)">
          <Input name="model" defaultValue={agent.model ?? ''} maxLength={100} />
        </Field>
      </div>
      <Field
        label="Instruções do sistema"
        hint="Armazenadas para configuração futura; nenhuma API de IA é chamada nesta versão."
      >
        <Textarea
          name="systemInstructions"
          defaultValue={agent.system_instructions ?? ''}
          maxLength={20000}
          className="min-h-44"
        />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button className="sm:justify-self-start" disabled={pending}>
        {pending ? 'Salvando…' : agent.id ? 'Salvar agente' : 'Cadastrar agente'}
      </Button>
    </form>
  );
}
