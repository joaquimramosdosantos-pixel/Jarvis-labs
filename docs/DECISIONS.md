# Decisões técnicas

## ADR-001 — Monólito modular no primeiro ciclo

O Jarvis Core começa como uma aplicação Next.js com fronteiras internas claras. Isso reduz operação e mantém a possibilidade de extrair workers para Railway quando existirem filas ou processamento de IA. Consequência: não há serviços vazios nem rede distribuída prematura.

## ADR-002 — Supabase RLS como autoridade multiempresa

A interface verifica papéis para experiência e as Server Actions para controle de fluxo, mas RLS é a barreira final. A decisão protege inclusive acessos diretos à API do Supabase. Consequência: toda tabela empresarial nova exige `organization_id`, índices e policies na mesma migration.

## ADR-003 — Slug estável e identificador UUID interno

URLs usam slug legível; relações e autorização usam UUID. O slug não é editável nesta versão para evitar quebra de links e redirects. Uma troca futura exigirá histórico de slugs.

## ADR-004 — Auditoria por trigger

Eventos obrigatórios são registrados no banco após mutações, reduzindo a chance de um novo cliente esquecer o log. O metadata deliberadamente não inclui instruções do agente nem payloads sensíveis.

## ADR-005 — Versões pinadas e deploy manualmente aprovado

Node 22, pnpm 9 e pacotes exatos tornam CI e desenvolvimento reproduzíveis. O pipeline prepara o build; promover para Vercel permanece uma decisão humana.

## ADR-006 — Motor comercial síncrono e determinístico

As automações iniciais executam no BFF durante mutações do CRM e em uma atualização operacional manual. Condições, scoring, SLA e fila são funções determinísticas; PostgreSQL fornece RLS, relações compostas e unicidade idempotente. Consequência: a operação funciona sem infraestrutura adicional, mas tarefas recorrentes dependem do acionamento manual até existir aprovação para um worker agendado.
