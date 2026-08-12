# Plano de testes do motor comercial contínuo

## Objetivo

Provar isolamento multiempresa, integridade transacional, progressão sem starvation e proteção do invocador antes da primeira ativação real.

## Pirâmide

- **Unitários rápidos:** cursor, limite de lote, fairness e comparação constante do segredo.
- **Contratos de migration:** preflight, RLS, grants, kill switches, DRY_RUN, índices e dead-letter.
- **Integração PostgreSQL:** fixtures A/B, operações cross-tenant, rollback, retry e resíduos.
- **Concorrência real:** duas conexões com `dblink`, claims distintos e limpeza sentinela.
- **HTTP controlado:** endpoint sem segredo, segredo inválido, rate limit/lock e ciclo autenticado com a conta dedicada.

## Casos críticos

| Área         | Prova                                                          | Tipo                  |
| ------------ | -------------------------------------------------------------- | --------------------- |
| Cursor       | página cheia avança; página final reinicia                     | Unitário              |
| Fairness     | organização nunca executada/mais antiga vem primeiro           | Unitário + PostgreSQL |
| Tempestade   | menor limite configurado prevalece; nenhum descarte silencioso | Unitário + contrato   |
| Kill switch  | global, organização, regra e sequência bloqueiam execução      | Contrato + PostgreSQL |
| DRY_RUN      | registra intenção, não consome tentativa nem altera CRM        | PostgreSQL            |
| Endpoint     | bearer ausente/incorreto retorna 401                           | Unitário/HTTP         |
| Rate limit   | segundo ciclo dentro da janela é recusado                      | PostgreSQL/HTTP       |
| Dead-letter  | nota, descarte e requeue auditados                             | PostgreSQL/UI         |
| Concorrência | dois workers recebem IDs diferentes                            | Duas sessões reais    |
| Reinício     | lock vencido é recuperado sem duplicar efeito                  | PostgreSQL            |
| RLS          | SELECT/INSERT/UPDATE/DELETE e FKs A×B                          | PostgreSQL            |

## Critério de liberação

Prettier, ESLint, TypeScript, testes unitários/contrato, build e segredos precisam passar. Os dois roteiros PostgreSQL devem ser executados em Supabase controlado e seus outputs arquivados. Sem PostgreSQL disponível, esses itens permanecem explicitamente pendentes; testes estáticos não substituem a prova real.
