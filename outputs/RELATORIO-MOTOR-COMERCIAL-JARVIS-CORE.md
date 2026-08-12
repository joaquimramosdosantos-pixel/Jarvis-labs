# Relatório — Motor comercial do Jarvis Core

## Arquitetura

Fluxo: evento comercial, seleção por organização/evento/prioridade, condições, claim idempotente, ações internas e registro do resultado. Cadeias preservam `chain_id`, profundidade e regras visitadas.

## Eventos e ações

Eventos: `lead_created`, `lead_updated`, `lead_stage_changed`, `opportunity_created`, `opportunity_stage_changed`, `opportunity_won`, `opportunity_lost`, `activity_created`, `activity_completed` e `activity_overdue`.

Ações: atribuir responsável, alterar status/temperatura/etapa, criar atividade/follow-up/nota/oportunidade, definir próxima ação/data, adicionar/remover tag, atualizar probabilidade, qualificar lead e marcar oportunidade ganha/perdida.

## Banco, idempotência e loops

Migration `20260806230000_crm_commercial_engine.sql`: lead tags, regras, execuções, sequências, etapas, inscrições, SLA, scoring, alertas e scores. Todas as entidades empresariais possuem RLS e relações compostas.

- Execução única por organização/chave.
- Atividade automática e alerta com chaves únicas.
- Profundidade máxima de oito níveis.
- Regra visitada não repete na cadeia.
- Erros são registrados como execução `failed`.

## Follow-up, SLA, scoring e fila

Follow-ups geram atividades internas e param em conversão, perda ou interação manual. SLA gera alertas. Scoring 0–100 registra fatores e versão. A fila prioriza vencimentos, leads quentes/sem contato e oportunidades paradas/próximas do fechamento.

## Limitações

O processamento recorrente depende de **Atualizar operações**. Não há cron, worker, WhatsApp, e-mail, LLM ou integração externa. Mutações diretas fora dos Server Actions não emitem eventos nesta fase.

## Validação executada

- 78 testes aprovados na execução completa; os grupos reexecutados após os ajustes finais também passaram.
- TypeScript aprovado.
- Build Next.js aprovado, incluindo lint/tipos integrados, 27 rotas e geração de páginas.
- Prettier e verificação de segredos aprovados.
- Revisão estática cobre RLS, `organization_id`, chaves compostas, idempotência e colunas imutáveis.
- A auditoria final não alcançou o registry por `EACCES`; nenhuma dependência mudou nesta etapa e a auditoria imediatamente anterior do mesmo lockfile encontrou zero vulnerabilidades.
