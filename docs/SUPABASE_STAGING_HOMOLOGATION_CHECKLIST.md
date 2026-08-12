# Checklist operacional — homologação Supabase staging

## Resultado esperado

Homologar o motor comercial exclusivamente em um projeto Supabase de staging, manter `dry_run=true`, não conectar comunicação externa e produzir evidências reproduzíveis. Este roteiro não autoriza produção nem `dry_run=false`.

## 1. Identificação e bloqueio do destino

- [ ] Registrar responsável, data, janela e nome do projeto de staging.
- [ ] Confirmar no painel Supabase que o projeto não contém dados ou usuários de produção.
- [ ] Confirmar backup recente ou capacidade de recriar integralmente o staging.
- [ ] Registrar os project refs de staging e produção em um cofre operacional; nunca em arquivos do repositório ou no chat.
- [ ] Usar Node 22 LTS, pnpm 9.15.9, Supabase CLI, `psql` e `pg_dump`.
- [ ] Definir as variáveis abaixo somente no terminal seguro. URLs PostgreSQL e credenciais não devem entrar no histórico, relatório ou chat.

```powershell
$env:JARVIS_TARGET_ENVIRONMENT='staging'
$env:JARVIS_EXPECTED_IS_PAUSED='true'
$env:JARVIS_EXPECTED_DRY_RUN='true'
$env:SUPABASE_PROJECT_REF='<PROJECT_REF_STAGING>'
$env:SUPABASE_STAGING_PROJECT_REF='<PROJECT_REF_STAGING>'
$env:SUPABASE_PRODUCTION_PROJECT_REF='<PROJECT_REF_PRODUCAO>'
# SUPABASE_DB_URL e TEST_DATABASE_URL: fornecer pelo cofre do terminal, sem ecoar.
pnpm staging:preflight
```

**Pare imediatamente** se o preflight falhar ou se os project refs coincidirem.

## 2. Gates locais obrigatórios

```powershell
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --audit-level=high
pnpm secrets:check
pnpm build
git status --short
```

- [ ] Node pertence à linha 22 LTS e pnpm é 9.15.9.
- [ ] Todos os comandos terminaram com código zero.
- [ ] Alterações locais foram revisadas; nenhuma credencial aparece no diff.

## 3. Checkpoint humano antes do Supabase

Carlos deve revisar pelo menos: nome e project ref do staging, distinção do project ref de produção, migrations pendentes, backup, `is_paused=true`, `dry_run=true` e ausência de integrações externas. Sem essa confirmação, não executar a próxima seção.

## 4. Vinculação e migrations

```powershell
supabase link --project-ref $env:SUPABASE_PROJECT_REF
supabase projects list
supabase migration list
supabase db lint --linked
supabase db push --dry-run
```

- [ ] O projeto mostrado é staging.
- [ ] O `--dry-run` lista somente migrations realmente pendentes e na ordem do diretório.
- [ ] Nenhuma migration histórica foi editada.
- [ ] Salvar os outputs em diretório de evidências fora do repositório.

Após revisão humana do `--dry-run`:

```powershell
supabase db push
supabase migration list
supabase db lint --linked
psql $env:SUPABASE_DB_URL -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_staging_catalog.sql
```

- [ ] Registrar exatamente as versões aplicadas.
- [ ] A verificação de catálogo confirmou migrations, tabelas, RLS, índices, triggers, policies, functions e controle inicial pausado em DRY_RUN.
- [ ] Em qualquer incompatibilidade, interromper e criar somente migration corretiva aditiva.

## 5. Prova RLS A/B

```powershell
psql $env:SUPABASE_DB_URL -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_production_rls.sql
```

- [ ] O roteiro terminou em `ROLLBACK` e código zero.
- [ ] SELECT, INSERT, UPDATE, DELETE, troca de `organization_id` e referências A×B foram negados onde esperado.
- [ ] Regras, execuções, follow-ups, SLA, scoring, alertas, outbox, heartbeat, dead-letter e controles operacionais respeitaram RLS.
- [ ] A verificação final confirmou zero resíduos sentinela.

## 6. Conta dedicada e ativação de staging

- [ ] Criar uma conta exclusiva do worker, sem privilégios administrativos pessoais.
- [ ] Associá-la somente às organizações sentinela autorizadas.
- [ ] Armazenar `WORKER_INTERNAL_SECRET`, `WORKER_SUPABASE_EMAIL` e `WORKER_SUPABASE_PASSWORD` apenas no cofre server-side de staging.
- [ ] Executar a prova negativa de acesso a uma terceira organização não autorizada.
- [ ] Registrar identificador não secreto, responsável e data de rotação; nunca registrar os valores.

Aplicar por conexão administrativa controlada e confirmar o retorno:

```sql
update public.crm_worker_global_control
set is_paused=false, dry_run=true
where singleton;

select is_paused,dry_run
from public.crm_worker_global_control
where singleton;
```

O único resultado aceitável é `is_paused=false` e `dry_run=true`.

## 7. Concorrência em duas conexões

Use uma organização sentinela e um ator operacional dedicado. O roteiro agora recusa execução se o ambiente não estiver ativo em DRY_RUN.

```powershell
psql $env:TEST_DATABASE_URL -v ON_ERROR_STOP=1 `
  -v db_url="$env:TEST_DATABASE_URL" `
  -v organization_id='<UUID_ORG_SENTINELA>' `
  -v actor_id='<UUID_ATOR_SENTINELA>' `
  -f supabase/tests/commercial_engine_concurrency.sql
```

- [ ] Dois workers reivindicaram IDs distintos.
- [ ] Nenhum evento foi processado duas vezes.
- [ ] O controle global continuou com `dry_run=true`.
- [ ] As fixtures foram removidas.
- [ ] Arquivar os IDs atribuídos a cada worker.

## 8. Cenários e ciclos DRY_RUN

Criar dados controlados e sem dados pessoais reais para os dez cenários:

| #   | Cenário                 | Resultado obrigatório                                      |
| --- | ----------------------- | ---------------------------------------------------------- |
| 1   | Lead novo               | Regra pretendida registrada, sem mutação comercial         |
| 2   | Lead quente sem contato | Alerta/ação pretendida, sem alterar score ou lead          |
| 3   | Follow-up vencido       | Próximo passo pretendido, sem avançar inscrição            |
| 4   | Oportunidade parada     | Alerta pretendido, sem alterar oportunidade                |
| 5   | Atividade atrasada      | Tratamento pretendido, sem concluir atividade              |
| 6   | Regra desativada        | Nenhuma ação pretendida                                    |
| 7   | Organização pausada     | Organização ignorada                                       |
| 8   | Sequência pausada       | Nenhum avanço pretendido                                   |
| 9   | Evento duplicado        | Uma única intenção pela chave idempotente                  |
| 10  | Evento com falha        | Retry seguro e posterior dead-letter no limite configurado |

Antes do primeiro ciclo, gerar um dump somente das tabelas comerciais sentinela; repetir após o último ciclo e comparar os hashes. Incluir alertas e scores, que não podem ser alterados em DRY_RUN; excluir somente outbox, runs, ciclos, heartbeat e dead-letter, usados como evidência operacional.

```powershell
$evidenceDir=Join-Path $env:TEMP ('jarvis-staging-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $evidenceDir | Out-Null
$commercialTables=@(
  'crm_companies','crm_pipelines','crm_pipeline_stages','crm_contacts','crm_tags',
  'crm_contact_tags','crm_leads','crm_opportunities','crm_activities','crm_history',
  'crm_lead_tags','crm_automation_rules','crm_followup_sequences','crm_followup_steps',
  'crm_followup_enrollments','crm_sla_settings','crm_scoring_settings','crm_alerts','crm_lead_scores'
)
$dumpArgs=@('--data-only','--column-inserts','--no-owner','--no-privileges')
foreach($table in $commercialTables){$dumpArgs+=@('--table',('public.'+$table))}
& pg_dump $env:TEST_DATABASE_URL @dumpArgs | Set-Content -Encoding utf8 (Join-Path $evidenceDir 'commercial-before.sql')
Get-FileHash -Algorithm SHA256 (Join-Path $evidenceDir 'commercial-before.sql')
```

Defina a URL não secreta do endpoint de staging no terminal e execute três ciclos sem exibir o segredo:

```powershell
$env:WORKER_STAGING_URL='https://<HOST_EXCLUSIVO_DE_STAGING>'
$headers=@{Authorization=('Bearer '+$env:WORKER_INTERNAL_SECRET)}
1..3 | ForEach-Object {
  Invoke-RestMethod -Method Post -Uri ($env:WORKER_STAGING_URL+'/api/internal/commercial-worker') -Headers $headers
}
```

Consultar a evidência persistida diretamente no PostgreSQL:

```sql
select organization_id,worker_id,dry_run,claimed,processed,failed,dead_letter,
       duration_ms,status,started_at,finished_at
from public.crm_worker_cycles
order by started_at desc;

select organization_id,id,event_type,status,dry_run_count,last_dry_run_at,dry_run_result
from public.crm_event_outbox
where last_dry_run_at is not null
order by last_dry_run_at desc;

select organization_id,rule_id,entity_type,entity_id,status,actions_executed,finished_at
from public.crm_automation_runs
where status='simulated'
order by finished_at desc;
```

Por ciclo, registrar: organizações avaliadas, eventos lidos, regras correspondentes, ações/follow-ups/scores/alertas pretendidos, oportunidades paradas, retries, dead-letter e duração. Executar no mínimo três ciclos: processamento inicial, repetição idempotente e recuperação/retry.

Após o terceiro ciclo:

```powershell
& pg_dump $env:TEST_DATABASE_URL @dumpArgs | Set-Content -Encoding utf8 (Join-Path $evidenceDir 'commercial-after.sql')
$before=(Get-FileHash -Algorithm SHA256 (Join-Path $evidenceDir 'commercial-before.sql')).Hash
$after=(Get-FileHash -Algorithm SHA256 (Join-Path $evidenceDir 'commercial-after.sql')).Hash
if($before -ne $after){throw 'DRY_RUN alterou dados comerciais'}
Write-Output 'Hash comercial idêntico antes/depois.'
```

- [ ] Hash comercial antes e depois é idêntico.
- [ ] Apenas tabelas operacionais contêm registros de intenção.
- [ ] Kill switches global, organização, regra e sequência funcionaram.
- [ ] Fairness foi observada entre pelo menos duas organizações sentinela.

## 9. Critério de aprovação e parada segura

Marcar **APROVADO PARA ATIVAÇÃO INTERNA** somente se migrations, catálogo, RLS, concorrência, idempotência, fairness, retries, dead-letter, kill switches, hashes comerciais, segredos e gates locais estiverem aprovados com evidência.

Qualquer item pendente resulta em **NÃO APROVADO**. Em falha operacional:

```sql
update public.crm_worker_global_control
set is_paused=true, dry_run=true
where singleton;
```

Nunca executar `dry_run=false`, conectar IA, WhatsApp, e-mail, cron externo ou produção neste roteiro.

## 10. Registro final obrigatório

1. Ambiente e project ref não secreto usado.
2. Migrations aplicadas.
3. Resultado RLS por cenário.
4. IDs e resultado da concorrência.
5. Identificador não secreto da conta dedicada e escopo de organizações.
6. Quantidade de ciclos DRY_RUN.
7. Ações pretendidas observadas.
8. Hashes comerciais antes/depois.
9. Falhas encontradas.
10. Correções realizadas.
11. Riscos restantes.
12. Recomendação explícita de aprovação ou reprovação.
