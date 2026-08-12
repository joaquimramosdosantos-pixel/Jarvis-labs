# Relatório de entrega — Fundação Jarvis Core

Data: 6 de agosto de 2026

## 1. Resumo do que foi criado

Foi criada do zero a fundação técnica do Jarvis Core em um monorepo pnpm + Turborepo. A entrega contém landing page responsiva, autenticação Supabase por e-mail/senha, recuperação de senha, onboarding da primeira organização, autorização central por papel, dashboard sem métricas simuladas, gerenciamento de agentes, auditoria automática, migrations com RLS, testes, CI, proteção contra segredos e documentação operacional.

Growth AI, SaaS Builder, automação de marketing, WhatsApp, campanhas, execução financeira e execução de agentes por API ficaram deliberadamente fora do código e aparecem somente no roadmap.

## 2. Arquitetura adotada

- Monorepo com pnpm e Turborepo.
- Aplicação Next.js 15 App Router em `apps/web`.
- Server Components para leitura e Server Actions para mutações.
- Supabase Auth SSR com cookies, callback PKCE e renovação de sessão no middleware.
- Zod nas fronteiras de entrada e TypeScript estrito.
- Autorização central em `src/lib/auth`, reforçada por RLS no PostgreSQL.
- Auditoria no banco por triggers, independente do cliente usado.
- Front-end preparado para Vercel; serviços assíncronos futuros poderão ser extraídos para Railway.

## 3. Estrutura principal de pastas

```text
apps/web/                 Aplicação Next.js, componentes e testes
docs/                     Arquitetura, segurança, decisões e roadmap
scripts/                  Verificação local/CI de segredos
supabase/                 Configuração local e migration versionada
.github/workflows/        Pipeline de qualidade e segurança
```

## 4. Tabelas e políticas implementadas

### Tabelas

- `profiles`: perfil ligado a `auth.users`.
- `organizations`: empresa, slug único, logo opcional, segmento, status e proprietário.
- `organization_members`: vínculo usuário/empresa, papel, status e autor do convite futuro.
- `agents`: configuração do agente, finalidade, status, provedor/modelo opcionais e instruções.
- `activity_logs`: organização, usuário, ação, entidade, ID, metadata e timestamp.

### RLS e segurança de banco

- RLS habilitado nas cinco tabelas.
- Leitura empresarial somente para vínculo ativo na organização ativa.
- Atualização da organização somente para `owner` e `admin`.
- Leitura de agentes para membros; criação até `operator`; alteração/desativação até `manager`; exclusão para `owner/admin`.
- Auditoria visível a `owner`, `admin` e `manager`; sem `INSERT` direto para usuários autenticados.
- Linha do proprietário protegida contra promoção/alteração pelas policies comuns.
- Privilégios por coluna impedem trocar `owner_id`, `organization_id` e `created_by` por chamadas diretas.
- Bucket privado `organization-logos`, limitado a 2 MB e com policies por organização.
- Organizações suspensas/arquivadas deixam de autorizar membros automaticamente.
- Função transacional `create_organization` cria empresa e vínculo `owner` juntos.
- Triggers registram criação/alteração da empresa e criação/alteração/desativação/exclusão de agente.

## 5. Testes executados

- 3 arquivos de teste aprovados.
- 12 casos aprovados.
- Cobertura funcional: matriz central de papéis, regras de senha/slug e contrato da migration para vínculo empresarial, RLS e auditoria sem gravação direta.
- Teste de inicialização: Next.js dev server atingiu `Ready in 16.1s` em `http://localhost:3100`; foi encerrado intencionalmente pelo timeout de validação.

## 6. Resultado das validações

| Verificação                    | Resultado                                                      |
| ------------------------------ | -------------------------------------------------------------- |
| Instalação                     | Aprovada; 531 entradas verificadas na política de supply chain |
| Prettier                       | Aprovado                                                       |
| ESLint                         | Aprovado, zero avisos do lint                                  |
| TypeScript estrito             | Aprovado                                                       |
| Vitest                         | 12/12 aprovados                                                |
| Build de produção              | Aprovado; 14 rotas e middleware compilados                     |
| Detecção de segredos           | Aprovada                                                       |
| `pnpm audit --audit-level=low` | Aprovado; zero vulnerabilidades conhecidas                     |
| Servidor de desenvolvimento    | Aprovado                                                       |

O ambiente local fornecia Node 24 e pnpm 11. O projeto e o CI estão pinados para Node 22 LTS e pnpm 9.15.9; os manifests aceitam o runtime local apenas para permitir a validação. As configurações de override estão declaradas no formato compreendido pelas duas linhas do pnpm.

## 7. Riscos e limitações atuais

- A migration não foi aplicada a um banco real por ausência de credenciais do projeto Supabase.
- O teste automatizado de RLS é de contrato estático; uma matriz comportamental com dois usuários e duas organizações deve ser executada em Supabase local antes da produção.
- Confirmação de cadastro e recuperação de senha dependem do SMTP do Supabase.
- Google OAuth está preparado pelo callback, mas não ativado.
- Convites, upload do logotipo, leads, consumo/custo de IA e execução dos agentes ainda não existem.
- A chave pública anon/publishable é intencionalmente pública; nunca deve ser substituída por `service_role`.
- O Git foi inicializado, mas nenhum commit foi criado. A tentativa de renomear o branch vazio foi impedida pela permissão da pasta `.git` no sandbox.

## 8. Configurações manuais necessárias

1. Criar ou escolher o projeto Supabase.
2. Copiar `.env.example` para `.env.local` e preencher URL, chave pública e URL canônica.
3. Aplicar `supabase/migrations/20260806130000_jarvis_core_foundation.sql` via CLI após revisão.
4. Configurar `http://localhost:3000/auth/callback` e URLs de Preview/Produção no Supabase Auth.
5. Configurar SMTP para confirmação e recuperação de senha.
6. Inserir as três variáveis públicas na Vercel.
7. Fazer o primeiro commit e conectar o repositório remoto.
8. Aprovar manualmente o deploy após o CI verde.

## 9. Próximos cinco passos recomendados

1. Subir Supabase local e implementar testes comportamentais de isolamento com duas empresas.
2. Criar fluxo seguro de convites, transferência de propriedade e gestão de membros.
3. Implementar upload/recorte de logotipo no bucket privado.
4. Adicionar medição imutável de uso/custos de IA antes de conectar qualquer provedor.
5. Fazer um release de staging na Vercel com revisão manual e smoke tests de autenticação.

## 10. Lista exata de arquivos criados ou modificados

```text
.env.example
.github/workflows/quality.yml
.gitignore
.npmrc
.nvmrc
.prettierignore
.prettierrc.json
AGENTS.md
README.md
apps/web/components.json
apps/web/eslint.config.mjs
apps/web/next-env.d.ts
apps/web/next.config.ts
apps/web/package.json
apps/web/postcss.config.mjs
apps/web/src/app/(auth)/actions.ts
apps/web/src/app/(auth)/atualizar-senha/page.tsx
apps/web/src/app/(auth)/cadastro/page.tsx
apps/web/src/app/(auth)/entrar/page.tsx
apps/web/src/app/(auth)/layout.tsx
apps/web/src/app/(auth)/recuperar-senha/page.tsx
apps/web/src/app/acesso-negado/page.tsx
apps/web/src/app/app/[slug]/agentes/[agentId]/page.tsx
apps/web/src/app/app/[slug]/agentes/page.tsx
apps/web/src/app/app/[slug]/configuracoes/page.tsx
apps/web/src/app/app/[slug]/layout.tsx
apps/web/src/app/app/[slug]/page.tsx
apps/web/src/app/app/actions.ts
apps/web/src/app/app/layout.tsx
apps/web/src/app/app/nova-organizacao/page.tsx
apps/web/src/app/app/page.tsx
apps/web/src/app/auth/callback/route.ts
apps/web/src/app/globals.css
apps/web/src/app/layout.tsx
apps/web/src/app/not-found.tsx
apps/web/src/app/page.tsx
apps/web/src/components/app-forms.tsx
apps/web/src/components/auth-form.tsx
apps/web/src/components/brand.tsx
apps/web/src/components/organization-switcher.tsx
apps/web/src/components/ui.tsx
apps/web/src/lib/auth/authorization.ts
apps/web/src/lib/auth/permissions.test.ts
apps/web/src/lib/auth/permissions.ts
apps/web/src/lib/database/migration-contract.test.ts
apps/web/src/lib/env.ts
apps/web/src/lib/supabase/client.ts
apps/web/src/lib/supabase/middleware.ts
apps/web/src/lib/supabase/server.ts
apps/web/src/lib/utils.ts
apps/web/src/lib/validation/agent.ts
apps/web/src/lib/validation/auth.ts
apps/web/src/lib/validation/organization.ts
apps/web/src/lib/validation/schemas.test.ts
apps/web/src/middleware.ts
apps/web/tailwind.config.ts
apps/web/tsconfig.json
docs/ARCHITECTURE.md
docs/blueprint/ROADMAP.md
docs/DECISIONS.md
docs/SECURITY.md
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
scripts/check-secrets.mjs
supabase/config.toml
supabase/migrations/20260806130000_jarvis_core_foundation.sql
turbo.json
outputs/RELATORIO-ENTREGA-JARVIS-CORE.md
```
