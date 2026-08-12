import { NextResponse } from 'next/server';

import { requireOrganization } from '@/lib/auth/authorization';
import { createCsv } from '@/lib/crm/csv';

const exporters = {
  contacts: {
    headers: ['Nome', 'E-mail', 'Telefone', 'WhatsApp', 'Cargo', 'Origem', 'Status', 'Criado em'],
    fields: [
      'full_name',
      'email',
      'phone',
      'whatsapp',
      'job_title',
      'source',
      'status',
      'created_at',
    ],
  },
  companies: {
    headers: [
      'Razão social',
      'Nome fantasia',
      'CNPJ',
      'Segmento',
      'E-mail',
      'Telefone',
      'Cidade',
      'Estado',
      'Status',
      'Criada em',
    ],
    fields: [
      'legal_name',
      'trade_name',
      'tax_id',
      'segment',
      'email',
      'phone',
      'city',
      'state',
      'status',
      'created_at',
    ],
  },
  leads: {
    headers: [
      'Nome',
      'Origem',
      'Campanha',
      'Temperatura',
      'Status',
      'Valor estimado',
      'Probabilidade',
      'Próxima ação',
      'Data da ação',
      'Criado em',
    ],
    fields: [
      'name',
      'source',
      'campaign',
      'temperature',
      'status',
      'estimated_value',
      'probability',
      'next_action',
      'next_action_at',
      'created_at',
    ],
  },
  opportunities: {
    headers: [
      'Título',
      'Valor',
      'Moeda',
      'Probabilidade',
      'Fechamento previsto',
      'Status',
      'Motivo de perda',
      'Criada em',
    ],
    fields: [
      'title',
      'value',
      'currency',
      'probability',
      'expected_close_date',
      'status',
      'loss_reason',
      'created_at',
    ],
  },
} as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; entity: string }> },
) {
  const { slug, entity } = await params;
  const config = exporters[entity as keyof typeof exporters];
  if (!config) return NextResponse.json({ error: 'Exportação não encontrada.' }, { status: 404 });
  const { supabase, organization } = await requireOrganization(slug, 'crm:export');
  let result;
  if (entity === 'contacts') {
    result = await supabase
      .from('crm_contacts')
      .select('full_name,email,phone,whatsapp,job_title,source,status,created_at')
      .eq('organization_id', organization.id)
      .limit(10_000);
  } else if (entity === 'companies') {
    result = await supabase
      .from('crm_companies')
      .select('legal_name,trade_name,tax_id,segment,email,phone,city,state,status,created_at')
      .eq('organization_id', organization.id)
      .limit(10_000);
  } else if (entity === 'leads') {
    result = await supabase
      .from('crm_leads')
      .select(
        'name,source,campaign,temperature,status,estimated_value,probability,next_action,next_action_at,created_at',
      )
      .eq('organization_id', organization.id)
      .limit(10_000);
  } else {
    result = await supabase
      .from('crm_opportunities')
      .select('title,value,currency,probability,expected_close_date,status,loss_reason,created_at')
      .eq('organization_id', organization.id)
      .limit(10_000);
  }
  const { data, error } = result;
  if (error)
    return NextResponse.json({ error: 'Não foi possível exportar os dados.' }, { status: 500 });
  const rows = (data ?? []).map((row) =>
    config.fields.map((field) => (row as Record<string, unknown>)[field]),
  );
  await supabase.rpc('log_crm_export', {
    target_organization_id: organization.id,
    exported_entity: entity,
    exported_count: rows.length,
  });
  return new NextResponse(createCsv([...config.headers], rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="jarvis-${entity}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
