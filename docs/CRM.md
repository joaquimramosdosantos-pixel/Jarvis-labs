# CRM do Jarvis Core

## Escopo entregue

O primeiro módulo comercial cobre contatos e tags, empresas, leads, oportunidades, atividades, múltiplos pipelines configuráveis, Kanban responsivo, histórico comercial, dashboard com filtros, busca global e exportações CSV. Todos os números da interface vêm do banco; estados vazios são explícitos.

## Segurança multiempresa

Toda tabela comercial contém `organization_id` e tem RLS habilitado. As relações empresariais usam chaves estrangeiras compostas, por exemplo `(organization_id, company_id)`, para que um identificador válido de outra organização também seja recusado pelo PostgreSQL. Server Actions repetem o filtro da organização como defesa em profundidade e a autorização permanece centralizada em `src/lib/auth`.

Papéis `owner`, `admin` e `manager` administram pipelines. `operator` pode operar registros comerciais. `viewer` consulta e exporta. O histórico é escrito apenas por triggers e não concede escrita direta ao papel autenticado.

## Pipeline e atividades

Cada organização recebe um pipeline padrão com oito etapas. Um gerente pode criar pipelines, adicionar, renomear, reordenar e desativar etapas. O movimento de oportunidade usa a função transacional `move_crm_opportunity`, que confirma organização, pipeline e etapa e sincroniza probabilidade e estado ganho/perdido.

Atividades podem ser concluídas, canceladas e reagendadas. Pendências vencidas são apresentadas como atrasadas nos indicadores sem inventar registros.

## Validação

Os testes unitários cobrem permissões, métricas, CSV contra formula injection, transições e validação de tenant. O teste de contrato inspeciona RLS, `organization_id`, chaves compostas e imutabilidade do histórico. `supabase/tests/crm_rls.sql` exercita a recusa de uma referência entre duas organizações e deve ser executado contra o Supabase local após existir ao menos um perfil.

## Motor comercial operacional

O motor recebe eventos dos Server Actions do CRM, seleciona regras ativas por prioridade, avalia condições determinísticas e executa somente ações internas. Cada tentativa cria primeiro uma execução com chave única `(organization_id, idempotency_key)`. A cadeia carrega `chain_id`, profundidade máxima de oito níveis e a lista de regras já visitadas. Atividades geradas também possuem `automation_key` única.

Eventos suportados: criação/atualização/mudança de etapa de lead, criação/mudança/ganho/perda de oportunidade e criação/conclusão/atraso de atividade. Ações suportadas incluem atribuição, estados, temperatura, etapa, atividades, follow-ups, próxima ação, tags, notas, oportunidade e probabilidade.

Sequências geram atividades internas e param quando o lead converte, é perdido ou uma interação manual é concluída. SLA, scoring, alertas e etapas vencidas são recalculados pelo botão **Atualizar operações**. Essa entrada manual é deliberada nesta fase: não há cron, worker, mensagem externa ou IA ativa.
