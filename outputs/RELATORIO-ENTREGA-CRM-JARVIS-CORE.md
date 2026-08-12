# Relatório de entrega — CRM do Jarvis Core

## Resultado

Foi implementado o primeiro módulo funcional de CRM no monorepo atual, preservando o escopo do Jarvis Core. A entrega inclui contatos com tags e arquivamento, empresas, leads, oportunidades, atividades, múltiplos pipelines configuráveis, Kanban, histórico comercial, dashboard real, filtros, busca global e exportações CSV auditadas.

## Banco e segurança

- Migration aditiva `20260806213000_crm_foundation.sql`.
- `organization_id` obrigatório em todas as tabelas empresariais.
- RLS e policies por papel em todas as tabelas do CRM.
- Chaves estrangeiras compostas impedem relações entre organizações.
- RPC transacional para movimento de oportunidades no pipeline.
- Histórico imutável por triggers e auditoria de exportações.
- Nenhuma chave `service_role`, segredo público ou integração externa foi adicionada.

## Interface e operação

- Dashboard do CRM com filtros por período, pipeline, responsável e origem.
- Cadastros e edições validados com Zod.
- Pipeline horizontal responsivo com drag-and-drop e alternativa por menu.
- Estados vazios, carregamento e erro explícitos.
- Confirmação para arquivar contato, alterar etapa ativa e concluir/cancelar atividade.
- Exportações CSV com neutralização de fórmulas e limite de 10.000 linhas.

## Verificações

- Testes unitários e de contrato: permissões, tenant, métricas, CSV, transições, RLS estrutural, chaves compostas e histórico.
- 43 testes automatizados aprovados; lint, TypeScript, Prettier, busca de segredos e build de produção aprovados.
- Auditoria de dependências: nenhuma vulnerabilidade conhecida.
- Script comportamental local: `supabase/tests/crm_rls.sql`.
- O script SQL local exige Supabase CLI/banco local com ao menos um perfil semeado.

Consulte `docs/CRM.md` para detalhes operacionais e de arquitetura.
