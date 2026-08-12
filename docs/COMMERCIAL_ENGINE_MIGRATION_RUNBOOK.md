# Runbook de migrations do motor comercial

## Pré-condições

- Use somente um projeto Supabase controlado e com backup recente.
- Confirme Node 22, pnpm 9.15.9 e Supabase CLI autenticada.
- Não execute em produção sem autorização explícita do Carlos.
- Defina `SUPABASE_DB_URL` apenas no terminal seguro; não grave a URL no repositório.

## Ordem obrigatória

1. `20260806230000_crm_commercial_engine.sql`
2. `20260806233000_crm_production_engine.sql`
3. `20260810120000_crm_continuous_operations.sql`

As migrations anteriores de fundação e CRM devem constar em `supabase_migrations.schema_migrations`. A última migration faz preflight antes de escrever: PostgreSQL 15+, relações e funções esperadas, triggers de outbox e ausência de tabelas ou policies conflitantes. Estado incompatível gera exceção e aborta a transação.

## Aplicação controlada

```powershell
supabase link --project-ref SEU_PROJECT_REF
supabase migration list
supabase db lint --linked
supabase db push --dry-run
supabase db push
supabase migration list
```

Revise o `--dry-run`: somente as três migrations pendentes, na ordem acima, podem aparecer. Se objetos comerciais já existirem sem registro correspondente na tabela de migrations, interrompa e investigue; não use `--force` nem edite migrations aplicadas.

## Verificação pós-migration

```powershell
supabase db lint --linked
psql $env:SUPABASE_DB_URL -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_production_rls.sql
```

Para concorrência real, crie uma organização sentinela e uma conta operadora membro dela:

```powershell
psql $env:TEST_DATABASE_URL -v ON_ERROR_STOP=1 -v db_url="$env:TEST_DATABASE_URL" -v organization_id="UUID_ORG" -v actor_id="UUID_ATOR" -f supabase/tests/commercial_engine_concurrency.sql
```

Registre os outputs. Os testes declaram claramente quando falham e verificam resíduos sentinela. O teste concorrente usa duas conexões reais via `dblink`.

## Rollback e escalonamento

Não reverta migrations aplicadas editando arquivos antigos. Se a migration falhar no preflight, preserve o erro e compare o catálogo real com os objetos listados no cabeçalho da migration. Se falhar após iniciar, o PostgreSQL desfaz a transação inteira.

Após uma aplicação concluída, mantenha o worker pausado. Caso seja necessário voltar a aplicação antes de liberar tráfego, restaure o backup do projeto controlado ou aplique uma migration compensatória revisada; não remova colunas ou tabelas manualmente. Escalone qualquer divergência de catálogo, RLS ou resíduo sentinela ao responsável pelo Supabase antes de prosseguir.

## Primeira ativação

1. Crie a conta Supabase dedicada ao worker e associe-a somente às organizações autorizadas.
2. Configure `WORKER_INTERNAL_SECRET`, `WORKER_SUPABASE_EMAIL` e `WORKER_SUPABASE_PASSWORD` apenas no servidor.
3. Mantenha `crm_worker_global_control.is_paused=true` e `dry_run=true` durante a validação.
4. Após revisar os resultados pretendidos, altere primeiro `is_paused=false`, mantendo `dry_run=true`.
5. Somente após aprovação humana altere `dry_run=false`.

## Rotação das credenciais do worker

Execute a rotação em uma janela controlada, sem reutilizar conta administrativa pessoal e sem registrar valores reais em arquivos, tickets ou logs:

1. Defina `crm_worker_global_control.is_paused=true` e confirme que não existe ciclo em execução.
2. Gere um novo `WORKER_INTERNAL_SECRET` e uma nova senha forte para a mesma conta dedicada, ou crie uma conta substituta com exatamente as mesmas associações empresariais mínimas.
3. Atualize `WORKER_INTERNAL_SECRET`, `WORKER_SUPABASE_EMAIL` e `WORKER_SUPABASE_PASSWORD` somente no cofre de segredos do ambiente servidor.
4. Invalide imediatamente o segredo e a senha anteriores. Se uma conta substituta foi criada, remova suas associações empresariais e desative a conta antiga.
5. Autentique a conta dedicada e confirme que ela acessa somente as organizações autorizadas. Repita as negativas cross-tenant do teste RLS antes de liberar o worker.
6. Execute um ciclo com `is_paused=false` e `dry_run=true`; confirme o heartbeat, o `worker_id` e zero alterações comerciais.
7. Se a validação falhar, volte a `is_paused=true`, revogue as novas credenciais e investigue sem restaurar credenciais possivelmente expostas.

Registre apenas data, responsável, ambiente, identificador não secreto da conta e resultado da validação. Nunca registre senhas, tokens ou o conteúdo de `WORKER_INTERNAL_SECRET`.

## Scheduler escolhido

O adaptador principal é um endpoint HTTP compatível com Vercel Cron: `POST /api/internal/commercial-worker`, com `Authorization: Bearer <WORKER_INTERNAL_SECRET>`. O endpoint só autentica, cria a sessão da conta dedicada e invoca o scheduler; regras de negócio permanecem no motor. Railway ou Supabase podem chamar o mesmo endpoint futuramente. Nenhum scheduler foi implantado.
