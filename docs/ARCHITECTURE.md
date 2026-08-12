# Arquitetura do Jarvis Core

## Visão geral

O workspace usa pnpm e Turborepo. A aplicação `@jarvis/web` reúne a interface Next.js e a camada BFF em Server Actions. O navegador recebe apenas a chave pública do Supabase; cookies de sessão são renovados pelo middleware e as ações recuperam o usuário validado com `getUser()`.

```text
Navegador -> Next.js (Vercel) -> Supabase Auth/PostgREST/Storage
                                   |
                                   +-> PostgreSQL + RLS + auditoria

Serviços assíncronos futuros -> Railway (fora do escopo atual)
```

## Limites de responsabilidade

- `src/app`: composição de páginas e mutações do caso de uso.
- `src/lib/auth`: fonte única dos papéis e permissões de interface/servidor.
- `src/lib/validation`: validação de fronteira antes de chamadas externas.
- PostgreSQL/RLS: autoridade final para isolamento entre organizações.
- Triggers de auditoria: registro imutável para eventos obrigatórios, independente da interface usada.

Uma rota empresarial sempre carrega o `slug`, resolve a organização sob RLS, confirma o vínculo ativo e verifica a permissão central. As mutações ainda filtram explicitamente por `organization_id`, criando defesa em profundidade.

## Modelo de autorização

`owner` e `admin` administram a empresa e membros; `manager` gerencia agentes, pipelines e lê auditoria; `operator` opera agentes e registros comerciais; `viewer` apenas consulta e pode exportar CSV. A função `has_org_role` executa como definer com `search_path` vazio para evitar recursão nas policies, mas é exposta somente a usuários autenticados.

O CRM mantém ações e consultas no BFF Next.js, mas delega ao PostgreSQL as invariantes críticas: relações compostas por organização, movimento transacional de oportunidades, RLS e histórico imutável por triggers.

O motor comercial segue `evento -> regras -> condições -> claim idempotente -> ações internas -> execução`. O executor fica em `src/lib/automation`, separado dos componentes. Eventos encadeados preservam correlação e profundidade; erros de constraints ou RLS encerram a execução como falha.

## Escalabilidade

Os índices começam por `organization_id`, adequado ao principal eixo de consulta. Serviços intensivos, filas, provedores de IA e medição de uso deverão viver fora do request web e poderão ser implantados no Railway. Esse limite ainda não foi implementado para evitar complexidade prematura.
