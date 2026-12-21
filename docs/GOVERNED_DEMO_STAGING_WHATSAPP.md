# Demonstração governada, staging e WhatsApp oficial

## Estado local

A rota `/app/[slug]/crm/demonstracao-governada` usa somente dados sintéticos vinculados em memória ao `organization_id` da organização autenticada. Ela demonstra lead com consentimento, qualificação, aprovação humana simulada, follow-up simulado, custo por agente e conversão. Não grava aprovação, não envia mensagem, não chama IA e não gera custo real.

## Staging Supabase

1. Confirmar projeto exclusivo de staging, sem usuários ou dados de produção.
2. Rodar os gates locais e `pnpm staging:preflight` com variáveis somente no terminal seguro.
3. Revisar `supabase migration list`, `supabase db lint --linked` e `supabase db push --dry-run`.
4. Com aprovação humana de Carlos, aplicar migrations pendentes, incluindo aprovações e ledger de custo.
5. Executar provas RLS A/B, concorrência, idempotência e kill switches conforme o checklist de homologação.
6. Manter worker pausado ou em `dry_run=true` até evidências completas.
7. Registrar migrations, resultados, hashes e riscos. Sem staging aprovado, produção continua bloqueada.

## WhatsApp oficial

- Usar somente WhatsApp Business Platform oficial, número e conta da empresa cliente.
- Captar consentimento antes de qualquer conversa iniciada pela empresa e guardar prova, origem, data e finalidade.
- Fora da janela de atendimento, usar modelo aprovado pela Meta.
- Toda ação externa passa por agente, política, permissão, limite, risco e aprovação humana quando exigida.
- Respeitar opt-out imediatamente, teto diário, kill switch e segregação por organização.
- Registrar custo real por agente e empresa com chave idempotente.
- Nunca usar listas frias, disparo sem consentimento ou credenciais no repositório e no chat.

## Push, PR e privacidade

1. Revisar diff e confirmar ausência de segredos e dados reais.
2. Publicar a branch somente com autorização de Carlos.
3. Abrir PR descrevendo escopo, testes, migration aditiva e limites da demonstração.
4. Não fazer deploy automático a partir do PR sem aprovação manual.
5. Depois do merge, Carlos pode voltar o repositório para privado em Settings, Danger Zone, Change repository visibility.
6. Privatizar não apaga cópias nem histórico já exposto. Se alguma credencial real já entrou no histórico, rotacionar antes e depois da mudança.

## Pendências com acesso real

Projeto Supabase staging e produção identificados, backup, aplicação de migration, conta Meta/WhatsApp oficial, número, modelos aprovados, consentimento real, custo real, push/PR, deploy e decisão final de visibilidade.

## Auditoria de dependências em 21/12/2026

Dependências atualizadas localmente com Node 22 e pnpm 9.15.9: Next.js e eslint-config-next 15.5.31, React e React DOM 19.3.1, Zod 4.6.7, Supabase SSR 0.12.7, Supabase JS 2.121.0, Vitest 4.1.12 e overrides transitivos corrigidos para sharp, js-yaml, brace-expansion, source-map-js, postcss-selector-parser, semver, cross-spawn, tinypool, Vite e minimatch. Resultado final: `pnpm audit --audit-level=high` sem vulnerabilidades conhecidas. Format check, lint, typecheck, 113 testes, secrets check, staging governance local e build passaram com ambiente fictício.

## Governança pronta para staging

- Migration aditiva `20260811130000_governance_grants_immutability.sql` concede somente os privilégios necessários a `authenticated`, revoga `public` e `anon`, torna campos da solicitação imutáveis e impede transição depois de estado terminal.
- Prova `supabase/tests/governance_rls.sql` cobre leitura e escrita A/B, autoaprovação, aprovação por manager diferente e tentativa de trocar `organization_id`. Sempre faz rollback.
- `pnpm staging:governance` confere arquivos locais e imprime a sequência segura sem ler nem exibir segredos.
- Gate WhatsApp local apenas simulado exige prova de consentimento, ausência de opt-out, janela aberta ou modelo aprovado, governança, aprovação humana diferente e chave idempotente. Não chama a Meta e não aceita telefone nem credencial.
