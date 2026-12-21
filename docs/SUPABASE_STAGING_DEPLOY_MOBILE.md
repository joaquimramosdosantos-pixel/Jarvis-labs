# Supabase staging e Vercel Preview — roteiro seguro

Data: 21/12/2026. Este roteiro não autoriza produção, `dry_run=false`, campanhas, mensagens reais ou gasto. Faça um passo de cada vez e pare em qualquer divergência.

## Regras que não mudam

- Staging é um projeto Supabase novo e separado, sem usuários, dados ou chaves de produção.
- Nunca cole senha, chave, token, URL de banco ou captura com segredo no chat. Guarde no gerenciador de senhas, no Secure Vault quando Muse abrir a captura segura, ou direto no painel oficial.
- Não existe conector Supabase do Muse neste ambiente. Vercel e GitHub têm conectores próprios com login na página oficial; nunca peça nem envie token no chat.
- O Jarvis-labs é a fonte canônica do banco de staging. As tabelas Growth integradas já estão nas migrations do labs com prefixo `growth_`. Não aplique também o schema antigo do repositório Growth no mesmo projeto, porque ele cria tabelas sem prefixo e duplica o domínio.
- Worker nasce pausado e em `DRY_RUN`. Ações externas do Growth ficam desligadas.

## Passo 1 no celular: criar o projeto staging

1. Abra `supabase.com`, toque em **Start your project** ou **Dashboard** e entre com a conta oficial.
2. Toque em **New project**.
3. Nome sugerido: `jarvis-staging`.
4. Senha do banco: use **Generate a password** e guarde no gerenciador de senhas antes de continuar. Não mande a senha nem captura dela.
5. Região: escolha a mais perto do teste atual. A região não muda depois da criação; produção pode ser outro projeto e outra decisão.
6. Plano: confirme preço e limites na tela antes de aceitar qualquer cobrança. Sem aprovação explícita de Carlos, não assine plano pago.
7. Toque em **Create new project** e espere o provisionamento terminar.
8. Captura segura para mostrar a Muse: só o nome do projeto e o estado pronto. Esconda chaves, senha e URL de banco.

## Passo 2: backup e ponto de retorno

- Projeto novo e vazio pode ser recriado; registre nome, data, responsável e região fora do repositório.
- Em **Database > Backups**, confirme o que o plano oferece. Não presuma backup automático nem restauração pontual no plano gratuito.
- Antes de migrations em projeto com qualquer dado, faça dump pelo terminal seguro com `pg_dump`, guarde fora do repositório e confira o arquivo. Nunca coloque a URL do banco no histórico compartilhado, relatório ou chat.
- Rollback de migration não é apagar tabela no impulso. O caminho é parar o worker, voltar o front-end para o deployment anterior e criar migration corretiva aditiva revisada. Restaurar backup é último recurso e exige aprovação humana.

## Passo 3: onde ficam os valores, sem mostrar valores

No painel do projeto staging:

- **Project Settings > General**: project ref.
- **Project Settings > API** ou **Data API**: URL do projeto e chave pública anon/publishable.
- Chave `service_role`/secret: somente servidor, somente staging, nunca navegador, nunca `NEXT_PUBLIC_`, nunca no app web do labs.
- Senha do banco e URL PostgreSQL: somente terminal seguro ou cofre.

Variáveis do Jarvis-labs na Vercel, ambiente **Preview** primeiro:

| Variável                        | Onde                     | Observação                                  |
| ------------------------------- | ------------------------ | ------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Vercel Preview           | URL do projeto staging                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel Preview           | Chave pública, protegida por RLS            |
| `NEXT_PUBLIC_SITE_URL`          | Vercel Preview           | URL Preview gerada pela Vercel              |
| `WORKER_INTERNAL_SECRET`        | Vercel Preview, servidor | Aleatório longo, gerado e guardado no cofre |
| `WORKER_SUPABASE_EMAIL`         | Vercel Preview, servidor | Conta dedicada do worker de staging         |
| `WORKER_SUPABASE_PASSWORD`      | Vercel Preview, servidor | Senha dessa conta, só no cofre/painel       |

Variáveis só do terminal seguro para preflight e testes SQL, nunca na Vercel:

- `JARVIS_TARGET_ENVIRONMENT`
- `JARVIS_EXPECTED_IS_PAUSED`
- `JARVIS_EXPECTED_DRY_RUN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_STAGING_PROJECT_REF`
- `SUPABASE_PRODUCTION_PROJECT_REF`
- `SUPABASE_DB_URL`
- `TEST_DATABASE_URL`

Não cadastre no Preview do labs: `SUPABASE_SERVICE_ROLE_KEY`, chaves de IA, Meta, WhatsApp, Stripe ou qualquer credencial de produção.

## Passo 4: gates locais

Use Node 22 LTS e pnpm 9.15.9.

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --audit-level=high
pnpm secrets:check
pnpm staging:governance
pnpm build
git status --short
```

Com as variáveis de staging somente no terminal seguro:

```bash
pnpm staging:preflight
```

Pare se o preflight falhar, se staging e produção tiverem o mesmo project ref, ou se o diff mostrar segredo.

## Passo 5: migrations com dry-run

```bash
supabase login
supabase link --project-ref <PROJECT_REF_STAGING>
supabase projects list
supabase migration list
supabase db lint --linked
supabase db push --dry-run
```

Confira na tela, um item por vez: projeto é `jarvis-staging`, migrations pendentes são só as do labs, ordem crescente, nenhuma migration histórica editada. Carlos aprova a lista do dry-run antes de qualquer `supabase db push`.

Migrations esperadas do labs:

1. `20260806130000_jarvis_core_foundation.sql`
2. `20260806213000_crm_foundation.sql`
3. `20260806224000_fix_jarvis_profile_signup.sql`
4. `20260806230000_crm_commercial_engine.sql`
5. `20260806233000_crm_production_engine.sql`
6. `20260810120000_crm_continuous_operations.sql`
7. `20260811120000_governance_approvals_costs.sql`
8. `20260811130000_governance_grants_immutability.sql`
9. `20260811140000_growth_engine_governed.sql`

Depois da aprovação humana:

```bash
supabase db push
supabase migration list
supabase db lint --linked
```

## Passo 6: prova RLS A/B

Rode com a URL de staging somente no terminal seguro. Cada roteiro deve terminar com rollback e código zero, sem resíduo sentinela.

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_staging_catalog.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/crm_rls.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_production_rls.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/governance_rls.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/growth_rls.sql
```

Critério: empresa A não lê, cria, altera, apaga nem referencia dado da empresa B; troca de `organization_id` é negada; autoaprovação é negada; logs e custos ficam por empresa. Qualquer falha bloqueia Preview com dados e bloqueia produção.

## Passo 7: Auth e conta do worker

1. Em **Authentication > URL Configuration**, cadastre a URL Preview da Vercel e o callback `/auth/callback` desse Preview. Não use domínio de produção no staging.
2. Crie usuários sentinela A e B só para teste, sem dados pessoais reais.
3. Crie conta dedicada do worker, sem privilégio administrativo pessoal, associada somente às organizações sentinela autorizadas.
4. Confirme no banco que o controle global continua pausado e em `DRY_RUN` antes do Preview.
5. Não ative cron, WhatsApp, IA, e-mail externo ou campanha nesta etapa.

## Passo 8: Vercel Preview

1. Conecte a Vercel pelo conector oficial do Muse ou pelo painel oficial. Nunca token no chat.
2. Importe o repositório Jarvis-labs mantendo a raiz do monorepo.
3. Framework Next.js, Node 22. Confira build e install antes de salvar.
4. Cadastre as variáveis da tabela acima somente em **Preview**. Não copie para Production.
5. Faça deploy Preview somente após migrations e RLS aprovados e com aprovação manual de Carlos.
6. Abra a URL Preview, teste login sentinela, organização A, organização B, demonstração governada e ausência de dados cruzados.
7. Registre URL Preview, commit, migrations aplicadas e resultado RLS, sem segredos.

Rollback do Preview: na Vercel, promova ou reabra o deployment anterior conhecido como bom, ou apague o Preview de teste. Não promova para Production para corrigir staging.

## Passo 9: push, PR e privatização

1. Revisar diff e `git status`, confirmar ausência de segredos e dados reais.
2. Push da branch e PR somente com autorização de Carlos, preferencialmente pelo conector GitHub oficial após selecionar os repositórios.
3. PR descreve escopo, testes, migrations aditivas, limites da demonstração e que produção não está liberada.
4. Depois do merge e do Preview aprovado, Carlos pode voltar os repositórios para privado em **Settings > Danger Zone > Change repository visibility**.
5. Privatizar não apaga cópias, forks nem histórico já exposto. Se alguma credencial real já entrou no histórico, rotacione no provedor e atualize o cofre.

## Parada segura

Em qualquer falha: pare, não tente `db push` de novo sem ler o erro, mantenha worker pausado em `DRY_RUN`, não conecte produção e registre o erro sem segredos. Produção continua bloqueada sem staging aprovado, backup confirmado, RLS A/B real e aprovação manual de Carlos.
