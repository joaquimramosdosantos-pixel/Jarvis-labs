'use client';

import { useActionState, useState } from 'react';

import type { FormState } from '@/app/(auth)/actions';
import {
  createPipeline,
  createStage,
  saveActivity,
  saveCompany,
  saveContact,
  saveLead,
  saveOpportunity,
} from '@/app/app/[slug]/crm/actions';
import type { CrmOption } from '@/components/crm/shared';
import { Button, Field, Input, Select, StatusMessage, Textarea } from '@/components/ui';

const initialState: FormState = {};
const emptyOption = <option value="">Não atribuído</option>;

function Options({ options }: { options: CrmOption[] }) {
  return options.map((option) => (
    <option key={option.id} value={option.id}>
      {option.label}
    </option>
  ));
}

export function ContactForm({
  slug,
  contact,
  companies,
  members,
}: {
  slug: string;
  contact?: Record<string, string | null>;
  companies: CrmOption[];
  members: CrmOption[];
}) {
  const bound = saveContact.bind(null, slug, contact?.id ?? null);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Nome completo">
        <Input name="fullName" defaultValue={contact?.full_name ?? ''} required maxLength={160} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="E-mail">
          <Input name="email" type="email" defaultValue={contact?.email ?? ''} />
        </Field>
        <Field label="Cargo">
          <Input name="jobTitle" defaultValue={contact?.job_title ?? ''} maxLength={120} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Telefone">
          <Input name="phone" type="tel" defaultValue={contact?.phone ?? ''} />
        </Field>
        <Field label="WhatsApp">
          <Input name="whatsapp" type="tel" defaultValue={contact?.whatsapp ?? ''} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Empresa">
          <Select name="companyId" defaultValue={contact?.company_id ?? ''}>
            {emptyOption}
            <Options options={companies} />
          </Select>
        </Field>
        <Field label="Responsável">
          <Select name="assignedTo" defaultValue={contact?.assigned_to ?? ''}>
            {emptyOption}
            <Options options={members} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Origem">
          <Input name="source" defaultValue={contact?.source ?? ''} maxLength={100} />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={contact?.status ?? 'active'}>
            <option value="active">Ativo</option>
            <option value="inactive">Inativo</option>
          </Select>
        </Field>
      </div>
      <Field label="Observações">
        <Textarea name="notes" defaultValue={contact?.notes ?? ''} maxLength={5000} />
      </Field>
      <Field label="Tags" hint="Separe por vírgulas; até 10 tags">
        <Input
          name="tags"
          defaultValue={contact?.tags ?? ''}
          maxLength={500}
          placeholder="cliente, indicação, evento"
        />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending} className="sm:justify-self-start">
        {pending ? 'Salvando…' : contact ? 'Salvar contato' : 'Criar contato'}
      </Button>
    </form>
  );
}

export function CompanyForm({
  slug,
  company,
  members,
}: {
  slug: string;
  company?: Record<string, string | null>;
  members: CrmOption[];
}) {
  const bound = saveCompany.bind(null, slug, company?.id ?? null);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Razão social ou nome">
          <Input name="legalName" defaultValue={company?.legal_name ?? ''} required />
        </Field>
        <Field label="Nome fantasia">
          <Input name="tradeName" defaultValue={company?.trade_name ?? ''} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="CNPJ" hint="Somente números">
          <Input
            name="taxId"
            inputMode="numeric"
            defaultValue={company?.tax_id ?? ''}
            maxLength={14}
          />
        </Field>
        <Field label="Segmento">
          <Input name="segment" defaultValue={company?.segment ?? ''} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Site">
          <Input name="website" type="url" defaultValue={company?.website ?? ''} />
        </Field>
        <Field label="E-mail">
          <Input name="email" type="email" defaultValue={company?.email ?? ''} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Telefone">
          <Input name="phone" type="tel" defaultValue={company?.phone ?? ''} />
        </Field>
        <Field label="WhatsApp">
          <Input name="whatsapp" type="tel" defaultValue={company?.whatsapp ?? ''} />
        </Field>
      </div>
      <Field label="Endereço">
        <Input name="address" defaultValue={company?.address ?? ''} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Cidade">
          <Input name="city" defaultValue={company?.city ?? ''} />
        </Field>
        <Field label="Estado">
          <Input name="state" defaultValue={company?.state ?? ''} />
        </Field>
        <Field label="País">
          <Input name="country" defaultValue={company?.country ?? 'Brasil'} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Responsável">
          <Select name="assignedTo" defaultValue={company?.assigned_to ?? ''}>
            {emptyOption}
            <Options options={members} />
          </Select>
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={company?.status ?? 'active'}>
            <option value="active">Ativa</option>
            <option value="inactive">Inativa</option>
          </Select>
        </Field>
      </div>
      <Field label="Observações">
        <Textarea name="notes" defaultValue={company?.notes ?? ''} />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending} className="sm:justify-self-start">
        {pending ? 'Salvando…' : company ? 'Salvar empresa' : 'Criar empresa'}
      </Button>
    </form>
  );
}

export function LeadForm({
  slug,
  lead,
  contacts,
  companies,
  members,
  stages,
}: {
  slug: string;
  lead?: Record<string, string | null>;
  contacts: CrmOption[];
  companies: CrmOption[];
  members: CrmOption[];
  stages: CrmOption[];
}) {
  const bound = saveLead.bind(null, slug, lead?.id ?? null);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Nome">
        <Input name="name" defaultValue={lead?.name ?? ''} required />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Contato">
          <Select name="contactId" defaultValue={lead?.contact_id ?? ''}>
            {emptyOption}
            <Options options={contacts} />
          </Select>
        </Field>
        <Field label="Empresa">
          <Select name="companyId" defaultValue={lead?.company_id ?? ''}>
            {emptyOption}
            <Options options={companies} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Origem">
          <Input name="source" defaultValue={lead?.source ?? ''} />
        </Field>
        <Field label="Campanha">
          <Input name="campaign" defaultValue={lead?.campaign ?? ''} />
        </Field>
      </div>
      <Field label="Interesse">
        <Textarea name="interest" defaultValue={lead?.interest ?? ''} className="min-h-20" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Temperatura">
          <Select name="temperature" defaultValue={lead?.temperature ?? 'cold'}>
            <option value="cold">Frio</option>
            <option value="warm">Morno</option>
            <option value="hot">Quente</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={lead?.status ?? 'new'}>
            <option value="new">Novo</option>
            <option value="contacted">Contatado</option>
            <option value="qualified">Qualificado</option>
            <option value="unqualified">Não qualificado</option>
            <option value="converted">Convertido</option>
            <option value="lost">Perdido</option>
          </Select>
        </Field>
        <Field label="Etapa">
          <Select name="stageId" defaultValue={lead?.stage_id ?? ''}>
            {emptyOption}
            <Options options={stages} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Valor estimado">
          <Input
            name="estimatedValue"
            type="number"
            min="0"
            step="0.01"
            defaultValue={lead?.estimated_value ?? '0'}
          />
        </Field>
        <Field label="Probabilidade">
          <Input
            name="probability"
            type="number"
            min="0"
            max="100"
            defaultValue={lead?.probability ?? '0'}
          />
        </Field>
        <Field label="Responsável">
          <Select name="assignedTo" defaultValue={lead?.assigned_to ?? ''}>
            {emptyOption}
            <Options options={members} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Próxima ação">
          <Input name="nextAction" defaultValue={lead?.next_action ?? ''} />
        </Field>
        <Field label="Data da próxima ação">
          <Input
            name="nextActionAt"
            type="datetime-local"
            defaultValue={lead?.next_action_at?.slice(0, 16) ?? ''}
          />
        </Field>
      </div>
      <Field label="Qualificação">
        <Textarea name="qualification" defaultValue={lead?.qualification ?? ''} />
      </Field>
      <Field label="Motivo de perda">
        <Textarea name="lossReason" defaultValue={lead?.loss_reason ?? ''} className="min-h-20" />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending} className="sm:justify-self-start">
        {pending ? 'Salvando…' : lead ? 'Salvar lead' : 'Criar lead'}
      </Button>
    </form>
  );
}

export function OpportunityForm({
  slug,
  opportunity,
  leads,
  contacts,
  companies,
  members,
  pipelines,
  stages,
}: {
  slug: string;
  opportunity?: Record<string, string | null>;
  leads: CrmOption[];
  contacts: CrmOption[];
  companies: CrmOption[];
  members: CrmOption[];
  pipelines: CrmOption[];
  stages: (CrmOption & { pipelineId: string })[];
}) {
  const bound = saveOpportunity.bind(null, slug, opportunity?.id ?? null);
  const [state, action, pending] = useActionState(bound, initialState);
  const initialPipeline = opportunity?.pipeline_id ?? pipelines[0]?.id ?? '';
  const [pipelineId, setPipelineId] = useState(initialPipeline);
  const [stageId, setStageId] = useState(
    opportunity?.stage_id ?? stages.find((stage) => stage.pipelineId === initialPipeline)?.id ?? '',
  );
  const pipelineStages = stages.filter((stage) => stage.pipelineId === pipelineId);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Título">
        <Input name="title" defaultValue={opportunity?.title ?? ''} required />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Lead">
          <Select name="leadId" defaultValue={opportunity?.lead_id ?? ''}>
            {emptyOption}
            <Options options={leads} />
          </Select>
        </Field>
        <Field label="Contato">
          <Select name="contactId" defaultValue={opportunity?.contact_id ?? ''}>
            {emptyOption}
            <Options options={contacts} />
          </Select>
        </Field>
        <Field label="Empresa">
          <Select name="companyId" defaultValue={opportunity?.company_id ?? ''}>
            {emptyOption}
            <Options options={companies} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Pipeline">
          <Select
            name="pipelineId"
            value={pipelineId}
            onChange={(event) => {
              const next = event.target.value;
              setPipelineId(next);
              setStageId(stages.find((stage) => stage.pipelineId === next)?.id ?? '');
            }}
            required
          >
            <Options options={pipelines} />
          </Select>
        </Field>
        <Field label="Etapa">
          <Select
            name="stageId"
            value={stageId}
            onChange={(event) => setStageId(event.target.value)}
            required
          >
            {pipelineStages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-4">
        <Field label="Valor">
          <Input
            name="value"
            type="number"
            min="0"
            step="0.01"
            defaultValue={opportunity?.value ?? '0'}
          />
        </Field>
        <Field label="Moeda">
          <Input name="currency" defaultValue={opportunity?.currency ?? 'BRL'} maxLength={3} />
        </Field>
        <Field label="Probabilidade">
          <Input
            name="probability"
            type="number"
            min="0"
            max="100"
            defaultValue={opportunity?.probability ?? '0'}
          />
        </Field>
        <Field label="Previsão">
          <Input
            name="expectedCloseDate"
            type="date"
            defaultValue={opportunity?.expected_close_date ?? ''}
          />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Responsável">
          <Select name="assignedTo" defaultValue={opportunity?.assigned_to ?? ''}>
            {emptyOption}
            <Options options={members} />
          </Select>
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={opportunity?.status ?? 'open'}>
            <option value="open">Aberta</option>
            <option value="won">Ganha</option>
            <option value="lost">Perdida</option>
            <option value="cancelled">Cancelada</option>
          </Select>
        </Field>
      </div>
      <Field label="Descrição">
        <Textarea name="description" defaultValue={opportunity?.description ?? ''} />
      </Field>
      <Field label="Motivo de perda">
        <Textarea
          name="lossReason"
          defaultValue={opportunity?.loss_reason ?? ''}
          className="min-h-20"
        />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending} className="sm:justify-self-start">
        {pending ? 'Salvando…' : opportunity ? 'Salvar oportunidade' : 'Criar oportunidade'}
      </Button>
    </form>
  );
}

export function ActivityForm({
  slug,
  activity,
  contacts,
  leads,
  opportunities,
  members,
}: {
  slug: string;
  activity?: Record<string, string | null>;
  contacts: CrmOption[];
  leads: CrmOption[];
  opportunities: CrmOption[];
  members: CrmOption[];
}) {
  const bound = saveActivity.bind(null, slug, activity?.id ?? null);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tipo">
          <Select name="type" defaultValue={activity?.type ?? 'task'}>
            <option value="task">Tarefa</option>
            <option value="call">Ligação</option>
            <option value="meeting">Reunião</option>
            <option value="email">E-mail</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="follow_up">Acompanhamento</option>
            <option value="note">Nota</option>
          </Select>
        </Field>
        <Field label="Prioridade">
          <Select name="priority" defaultValue={activity?.priority ?? 'medium'}>
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </Select>
        </Field>
      </div>
      <Field label="Título">
        <Input name="title" defaultValue={activity?.title ?? ''} required />
      </Field>
      <Field label="Descrição">
        <Textarea name="description" defaultValue={activity?.description ?? ''} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Contato">
          <Select name="contactId" defaultValue={activity?.contact_id ?? ''}>
            {emptyOption}
            <Options options={contacts} />
          </Select>
        </Field>
        <Field label="Lead">
          <Select name="leadId" defaultValue={activity?.lead_id ?? ''}>
            {emptyOption}
            <Options options={leads} />
          </Select>
        </Field>
        <Field label="Oportunidade">
          <Select name="opportunityId" defaultValue={activity?.opportunity_id ?? ''}>
            {emptyOption}
            <Options options={opportunities} />
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Responsável">
          <Select name="assignedTo" defaultValue={activity?.assigned_to ?? ''}>
            {emptyOption}
            <Options options={members} />
          </Select>
        </Field>
        <Field label="Data e hora">
          <Input
            name="scheduledAt"
            type="datetime-local"
            defaultValue={activity?.scheduled_at?.slice(0, 16) ?? ''}
            required
          />
        </Field>
      </div>
      <Field label="Resultado">
        <Textarea name="result" defaultValue={activity?.result ?? ''} className="min-h-20" />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending} className="sm:justify-self-start">
        {pending ? 'Salvando…' : activity ? 'Reagendar atividade' : 'Criar atividade'}
      </Button>
    </form>
  );
}

export function PipelineForm({ slug }: { slug: string }) {
  const bound = createPipeline.bind(null, slug);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row">
      <Input name="name" placeholder="Nome do pipeline" required />
      <Button disabled={pending}>{pending ? 'Criando…' : 'Criar pipeline'}</Button>
      <StatusMessage error={state.error} success={state.success} />
    </form>
  );
}

export function StageForm({ slug, pipelineId }: { slug: string; pipelineId: string }) {
  const bound = createStage.bind(null, slug, pipelineId);
  const [state, action, pending] = useActionState(bound, initialState);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_100px_120px_auto]">
      <Input name="name" placeholder="Nova etapa" required />
      <Input name="position" type="number" min="1" max="100" placeholder="Ordem" required />
      <Input name="probability" type="number" min="0" max="100" placeholder="Prob. %" required />
      <Button disabled={pending}>{pending ? 'Criando…' : 'Adicionar'}</Button>
      <div className="sm:col-span-4">
        <StatusMessage error={state.error} success={state.success} />
      </div>
    </form>
  );
}
