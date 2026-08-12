'use client';

import { useActionState } from 'react';

import type { FormState } from '@/app/(auth)/actions';
import {
  enrollLead,
  saveAutomationRule,
  saveFollowupSequence,
  saveFollowupStep,
  saveScoringSettings,
  saveSlaSettings,
} from '@/app/app/[slug]/crm/operacoes/actions';
import type { CrmOption } from '@/components/crm/shared';
import { Button, Field, Input, Select, StatusMessage, Textarea } from '@/components/ui';

const initial: FormState = {};
const options = (items: CrmOption[]) =>
  items.map((item) => (
    <option key={item.id} value={item.id}>
      {item.label}
    </option>
  ));

export function AutomationRuleForm({
  slug,
  pipelines,
  stages,
}: {
  slug: string;
  pipelines: CrmOption[];
  stages: CrmOption[];
}) {
  const [state, action, pending] = useActionState(
    saveAutomationRule.bind(null, slug, null),
    initial,
  );
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nome">
        <Input name="name" required />
      </Field>
      <Field label="Descrição">
        <Textarea name="description" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Evento">
          <Select name="triggerEvent">
            <option value="lead_created">Lead criado</option>
            <option value="lead_updated">Lead atualizado</option>
            <option value="lead_stage_changed">Etapa do lead alterada</option>
            <option value="opportunity_created">Oportunidade criada</option>
            <option value="opportunity_stage_changed">Etapa da oportunidade alterada</option>
            <option value="opportunity_won">Oportunidade ganha</option>
            <option value="opportunity_lost">Oportunidade perdida</option>
            <option value="activity_created">Atividade criada</option>
            <option value="activity_completed">Atividade concluída</option>
            <option value="activity_overdue">Atividade atrasada</option>
          </Select>
        </Field>
        <Field label="Prioridade">
          <Input name="priority" type="number" defaultValue="100" min="1" max="1000" />
        </Field>
      </div>
      <div className="rounded-xl border p-4">
        <p className="mb-3 text-sm font-medium">Condição opcional</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input name="conditionField" placeholder="Campo: temperature" />
          <Select name="conditionOperator">
            <option value="eq">Igual</option>
            <option value="neq">Diferente</option>
            <option value="gt">Maior</option>
            <option value="gte">Maior ou igual</option>
            <option value="contains">Contém</option>
            <option value="exists">Existe</option>
          </Select>
          <Input name="conditionValue" placeholder="Valor: hot" />
        </div>
      </div>
      <div className="rounded-xl border p-4">
        <p className="mb-3 text-sm font-medium">Ação</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select name="actionType">
            <option value="assign_owner">Atribuir responsável</option>
            <option value="set_lead_status">Alterar status do lead</option>
            <option value="set_temperature">Alterar temperatura</option>
            <option value="set_stage">Alterar etapa</option>
            <option value="create_activity">Criar atividade</option>
            <option value="create_followup">Criar follow-up</option>
            <option value="set_next_action">Definir próxima ação</option>
            <option value="set_next_action_date">Definir data da próxima ação</option>
            <option value="add_tag">Adicionar tag</option>
            <option value="remove_tag">Remover tag</option>
            <option value="add_note">Registrar nota</option>
            <option value="create_opportunity">Criar oportunidade</option>
            <option value="update_probability">Atualizar probabilidade</option>
            <option value="qualify_lead">Qualificar lead</option>
            <option value="mark_opportunity_won">Marcar oportunidade ganha</option>
            <option value="mark_opportunity_lost">Marcar oportunidade perdida</option>
          </Select>
          <Input name="actionValue" placeholder="Valor, ID ou conteúdo" />
          <Input name="actionTitle" placeholder="Título da atividade/oportunidade" />
          <Input
            name="delayDays"
            type="number"
            min="0"
            max="365"
            defaultValue="0"
            placeholder="Atraso em dias"
          />
          <Select name="pipelineId">
            <option value="">Pipeline (quando aplicável)</option>
            {options(pipelines)}
          </Select>
          <Select name="stageId">
            <option value="">Etapa (quando aplicável)</option>
            {options(stages)}
          </Select>
        </div>
      </div>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="isActive" defaultChecked /> Ativa ao salvar
      </label>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>{pending ? 'Salvando…' : 'Criar automação'}</Button>
    </form>
  );
}

export function SequenceForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(saveFollowupSequence.bind(null, slug), initial);
  return (
    <form action={action} className="grid gap-3">
      <Input name="name" placeholder="Nome da sequência" required />
      <Textarea name="description" placeholder="Objetivo" />
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>Criar sequência</Button>
    </form>
  );
}
export function StepForm({ slug, sequenceId }: { slug: string; sequenceId: string }) {
  const [state, action, pending] = useActionState(
    saveFollowupStep.bind(null, slug, sequenceId),
    initial,
  );
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <Input name="title" placeholder="Título da atividade" required />
      <Input name="position" type="number" min="1" max="100" placeholder="Ordem" required />
      <Input
        name="delayDays"
        type="number"
        min="0"
        max="365"
        placeholder="Dia da sequência"
        required
      />
      <Select name="activityType">
        <option value="follow_up">Follow-up</option>
        <option value="call">Ligação</option>
        <option value="task">Tarefa</option>
        <option value="meeting">Reunião</option>
      </Select>
      <Select name="priority">
        <option value="medium">Média</option>
        <option value="high">Alta</option>
        <option value="urgent">Urgente</option>
        <option value="low">Baixa</option>
      </Select>
      <Button disabled={pending}>Adicionar etapa</Button>
      <div className="sm:col-span-2">
        <StatusMessage error={state.error} success={state.success} />
      </div>
    </form>
  );
}
export function EnrollmentForm({
  slug,
  sequences,
  leads,
  members,
}: {
  slug: string;
  sequences: CrmOption[];
  leads: CrmOption[];
  members: CrmOption[];
}) {
  const [state, action, pending] = useActionState(enrollLead.bind(null, slug), initial);
  return (
    <form action={action} className="grid gap-3">
      <Select name="sequenceId" required>
        <option value="">Selecione a sequência</option>
        {options(sequences)}
      </Select>
      <Select name="leadId" required>
        <option value="">Selecione o lead</option>
        {options(leads)}
      </Select>
      <Select name="assignedTo">
        <option value="">Responsável do lead</option>
        {options(members)}
      </Select>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>Associar lead</Button>
    </form>
  );
}

export function SlaForm({ slug, settings }: { slug: string; settings: Record<string, number> }) {
  const [state, action, pending] = useActionState(saveSlaSettings.bind(null, slug), initial);
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <Field label="Minutos até primeiro contato">
        <Input
          name="firstContactMinutes"
          type="number"
          min="5"
          defaultValue={settings.first_contact_minutes}
        />
      </Field>
      <Field label="Horas sem follow-up">
        <Input name="followupHours" type="number" min="1" defaultValue={settings.followup_hours} />
      </Field>
      <Field label="Dias sem movimentação">
        <Input
          name="staleOpportunityDays"
          type="number"
          min="1"
          defaultValue={settings.stale_opportunity_days}
        />
      </Field>
      <Field label="Limite de atividades vencidas">
        <Input
          name="overdueActivityLimit"
          type="number"
          min="0"
          defaultValue={settings.overdue_activity_limit}
        />
      </Field>
      <div className="sm:col-span-2">
        <StatusMessage error={state.error} success={state.success} />
        <Button disabled={pending}>Salvar SLA</Button>
      </div>
    </form>
  );
}
export function ScoringForm({
  slug,
  settings,
}: {
  slug: string;
  settings: { weights: Record<string, number>; source_scores: Record<string, number> };
}) {
  const [state, action, pending] = useActionState(saveScoringSettings.bind(null, slug), initial);
  const w = settings.weights;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {(
        [
          ['temperature', 'Temperatura'],
          ['source', 'Origem'],
          ['interest', 'Interesse'],
          ['estimatedValue', 'Valor estimado'],
          ['qualification', 'Qualificação'],
          ['recentActivity', 'Atividade recente'],
          ['responseSpeed', 'Velocidade de resposta'],
          ['funnelProgress', 'Avanço no funil'],
        ] as const
      ).map(([name, label]) => (
        <Field key={name} label={`Peso: ${label}`}>
          <Input
            name={name}
            type="number"
            min="0"
            max="100"
            defaultValue={
              w[
                name === 'estimatedValue'
                  ? 'estimated_value'
                  : name === 'recentActivity'
                    ? 'recent_activity'
                    : name === 'responseSpeed'
                      ? 'response_speed'
                      : name === 'funnelProgress'
                        ? 'funnel_progress'
                        : name
              ] ?? 0
            }
          />
        </Field>
      ))}
      <div className="sm:col-span-2">
        <Field label="Pontuação por origem (JSON)">
          <Textarea
            name="sourceScores"
            defaultValue={JSON.stringify(settings.source_scores, null, 2)}
          />
        </Field>
        <StatusMessage error={state.error} success={state.success} />
        <Button disabled={pending}>Salvar scoring</Button>
      </div>
    </form>
  );
}
