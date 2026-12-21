# Jarvis Labs

Fundação do **Jarvis Core**, uma aplicação SaaS multiempresa para administrar organizações, permissões, agentes de IA e rastreabilidade operacional. Growth AI e SaaS Builder aparecem apenas como visão de produto e não foram implementados.

## Stack e requisitos

- Node.js 22 LTS
- pnpm 9.15.9
- Next.js 15.5.22 + React 19.2.8 + TypeScript 5.9.3
- Tailwind CSS 3.4.19
- Supabase (PostgreSQL, Auth e Storage)
- Zod e Vitest
- Turborepo 2.10.8

As versões são exatas e o CI usa a mesma linha de runtime. Vercel é o destino preparado para o front-end; serviços assíncronos futuros poderão ser isolados no Railway.

## Instalação local

```bash
corepack enable
corepack prepare pnpm@9.15.9 --activate
pnpm install --frozen-lockfile
cp .env.example .env.local
```

No Windows PowerShell, use `Copy-Item .env.example .env.local`. Preencha as três variáveis descritas no arquivo e execute `pnpm dev`. O app estará em `http://localhost:3000`. Nenhuma chave `service_role` é necessária ou aceita no navegador.

## Configuração do Supabase

1. Crie um projeto e copie a URL e a chave pública anon/publishable para `.env.local`.
2. Em Authentication > URL Configuration, defina a URL do site e adicione `http://localhost:3000/auth/callback` aos redirecionamentos permitidos.
3. Para desenvolvimento local, instale a Supabase CLI e execute `supabase start` seguido de `supabase db reset`.
4. Em um projeto remoto previamente vinculado, revise a migration e execute `supabase db push`. Nunca aplique SQL destrutivo diretamente pelo painel.
5. O login Google está arquiteturalmente compatível com o callback PKCE, mas o provedor só deve ser ativado quando Client ID, segredo e URLs autorizadas estiverem configurados.

As migrations criam a fundação de identidade e organizações, o bucket privado `organization-logos` e o CRM do Jarvis Core com contatos, empresas, leads, oportunidades, atividades, pipelines, tags e histórico comercial protegido por RLS.

O CRM também inclui um motor determinístico com regras internas, follow-up, SLA, lead scoring, alertas, fila de trabalho e histórico de execuções. Nenhum desses recursos envia mensagens ou utiliza IA.

## Comandos de qualidade

O motor comercial contínuo possui matriz RLS A/B e teste de concorrência em duas conexões em `supabase/tests`. A aplicação controlada está descrita em [COMMERCIAL_ENGINE_MIGRATION_RUNBOOK.md](docs/COMMERCIAL_ENGINE_MIGRATION_RUNBOOK.md).

Antes de vincular um projeto remoto de homologação, execute `pnpm staging:preflight` e siga o [checklist operacional de staging](docs/SUPABASE_STAGING_HOMOLOGATION_CHECKLIST.md). O preflight bloqueia toolchain divergente, project ref não autorizado, produção e qualquer expectativa diferente de pausado em DRY_RUN.

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --audit-level=high
pnpm build
pnpm secrets:check
```

`pnpm check` executa formatação, lint, tipos, testes e build. Os testes de contrato garantem RLS e vínculos multiempresa; `supabase/tests/crm_rls.sql` fornece a verificação comportamental local da barreira de referências cruzadas.

## Deploy

1. Importe o repositório na Vercel e mantenha a raiz do monorepo.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `NEXT_PUBLIC_SITE_URL` em cada ambiente.
3. Cadastre a URL `/auth/callback` de Preview e Produção no Supabase.
4. Rode a migration no banco antes de promover o front-end.
5. Revise o CI e faça o deploy somente após aprovação manual do Carlos.
6. Para criar staging separado e Preview pelo celular, siga o [roteiro seguro de Supabase staging e deploy](docs/SUPABASE_STAGING_DEPLOY_MOBILE.md).

## Estrutura

```text
apps/web/                 Aplicação Next.js e testes
  src/app/                Rotas, páginas e Server Actions
  src/components/         Componentes reutilizáveis
  src/lib/auth/           Autenticação e autorização central
  src/lib/supabase/       Clientes SSR/browser e sessão
  src/lib/validation/     Schemas Zod
supabase/migrations/      Evolução versionada do banco e RLS
docs/                     Arquitetura, segurança e decisões
.github/workflows/        Qualidade e segurança automatizadas
```

## Limitações atuais

O worker contínuo, o endpoint protegido e os cursores estão preparados, porém não há cron ou deploy externo ativo. O estado inicial permanece pausado e em `DRY_RUN`.

- Não há convite de membros, upload de logotipo, medição de tokens/custos ou execução de agentes por API.
- A recuperação de senha e confirmação de cadastro dependem do SMTP configurado no Supabase.
- O dashboard do CRM exibe somente métricas comerciais reais; integrações de IA continuam fora do escopo.
- A execução agendada só deve ser ativada após migrations, testes PostgreSQL e revisão humana.

Veja [Arquitetura](docs/ARCHITECTURE.md), [CRM](docs/CRM.md), [Segurança](docs/SECURITY.md) e [Decisões técnicas](docs/DECISIONS.md).
