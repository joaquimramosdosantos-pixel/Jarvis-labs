# Operação contínua do motor comercial

## Fluxo transacional

As mutações principais de lead, oportunidade e atividade passam por `src/lib/crm/repository`. Triggers do PostgreSQL gravam o evento na `crm_event_outbox` na mesma transação que altera o estado principal. Por isso, RPCs e futuras mutações autorizadas fora dos Server Actions também produzem eventos.

Movimento de pipeline, execução de automações e avanço de follow-up usam RPCs transacionais. Configurações de regras, SLA, scoring e sequências ainda são gravadas diretamente pelas respectivas ações porque não são fontes de eventos comerciais.

## Worker

O worker interno reivindica lotes por organização com `FOR UPDATE SKIP LOCKED`. A posse é vinculada a um `worker_id`, validado novamente na execução e na conclusão. Eventos abandonados em `processing` podem ser retomados depois de 15 minutos.

Falhas usam backoff exponencial, limite configurável de tentativas e destino `dead_letter`. Regras concluídas preservam a chave idempotente; uma nova tentativa retorna o resultado existente sem repetir efeitos. Ações internas de uma regra executam em subtransação: qualquer falha desfaz todas as ações daquela tentativa e registra o índice responsável.

## Observabilidade

A página **Operações → Motor Comercial** usa somente dados persistidos para mostrar heartbeat, fila, throughput, retries, dead-letter, últimas falhas, tempo médio e regras com maior taxa de erro. Alertas registram os estados `open`, `acknowledged`, `resolved` e `dismissed`, responsável, resolução, datas, origem e entidade.

## Execução futura

Nesta fase, **Atualizar operações** invoca o worker em lote. A mesma função pode ser chamada futuramente por um processo autenticado e autorizado em Railway, Supabase ou infraestrutura equivalente. Nenhum cron, deploy ou serviço externo foi conectado.

O adaptador principal preparado é o endpoint `POST /api/internal/commercial-worker`. Ele exige segredo servidor, autentica uma conta Supabase dedicada e chama o scheduler sem conter regras comerciais. Rate limit e exclusão concorrente são persistidos no PostgreSQL.

Cada ciclo percorre as organizações por `last_scheduled_at`, processando no máximo um lote por organização. Cursores keyset independentes avançam leads, oportunidades, atividades e inscrições progressivamente. O estado inicial é globalmente pausado e em `DRY_RUN`.

## Verificação

`supabase/tests/commercial_engine_production_rls.sql` é transacional e termina em `ROLLBACK`. Ele cobre fixtures A/B, leitura e escrita cross-tenant, outbox, rollback multi-ação, retry idempotente, locking, dead-letter e recuperação de lock. Deve ser executado em um Supabase controlado após aplicar todas as migrations.
