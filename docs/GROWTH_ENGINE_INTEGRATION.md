# Growth Engine integrado e governado

Data: 21/12/2026

## Estado

O Growth Engine foi integrado ao Jarvis Core como módulo governado, sem identidade separada e sem provedores externos ativos. A demonstração coordenada roda Lead Qualifier, Sales Agent, Follow-up Agent e Analytics Agent em fila determinística, com estado, logs, idempotência e custo por `organization_id`.

WhatsApp continua apenas simulado e exige prova de consentimento, ausência de opt-out, janela aberta ou modelo aprovado, governança e aprovador humano diferente. Traffic Manager não cria, pausa nem aumenta orçamento de campanha real nesta fase; conta de anúncios de outra empresa é bloqueada e ação financeira exige autoridade humana.

## Banco

A migration `20260811140000_growth_engine_governed.sql` cria tabelas `growth_*` com:

- `organization_id` obrigatório em todas as tabelas de negócio;
- FKs compostas `(filho, organization_id)` para impedir cruzamento entre empresas;
- RLS forçada e políticas por membro da organização;
- `growth_agent_logs` por empresa, somente leitura e inserção para autenticados membros;
- consentimento com origem, data e finalidade, além de opt-out;
- fila em `growth_agent_tasks`, com risco, custo estimado/real, tentativas, aprovação e idempotência única por empresa;
- conta externa de campanha vinculada à mesma organização.

A prova para staging está em `supabase/tests/growth_rls.sql` e sempre faz rollback.

## Staging

Somente com aprovação de Carlos e projeto staging confirmado:

1. `pnpm staging:preflight`
2. `pnpm staging:governance`
3. `supabase migration list`
4. `supabase db lint --linked`
5. `supabase db push --dry-run`
6. Revisar o dry-run antes de qualquer `supabase db push`.
7. Rodar `supabase/tests/governance_rls.sql` e `supabase/tests/growth_rls.sql` com `ON_ERROR_STOP=1`.

Produção não está liberada sem staging, backup, RLS A/B real e revisão das migrations.

## Pendências reais

- Supabase staging e backup.
- Meta/WhatsApp/TikTok/Google oficiais, contas por empresa, modelos aprovados, consentimento e custos reais.
- Worker persistente ligado às tabelas `growth_*`, com lease, retry e dead-letter.
- Push, PR, deploy e decisão de voltar os repositórios para privado.
