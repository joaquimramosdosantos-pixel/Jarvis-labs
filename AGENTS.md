# Regras para agentes de programação

## Missão e escopo

- Preserve o isolamento multiempresa em todas as alterações. Todo dado empresarial deve conter `organization_id` e ser protegido por RLS.
- O foco atual é o Jarvis Core. Growth AI, SaaS Builder, AI Gateway e automações futuras pertencem apenas ao roadmap até aprovação explícita.
- Não apresente interfaces ou textos que sugiram integrações de IA ativas quando elas ainda não existem.

## Forma de trabalho

1. Leia este arquivo, o `README.md` e os documentos relevantes antes de editar.
2. Inspecione o estado do Git e preserve alterações que não pertencem à tarefa.
3. Trabalhe em mudanças pequenas, com nomes técnicos em inglês e interface em português brasileiro.
4. Valide a entrada com Zod e mantenha autorização central em `src/lib/auth`.
5. Mudanças no banco exigem uma migration nova, aditiva e revisável. Nunca edite uma migration já aplicada.
6. Ao concluir, execute `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit --audit-level=high` e `pnpm build`.

## Segurança

- Nunca use a chave `service_role` no app web nem prefixe segredos com `NEXT_PUBLIC_`.
- Não confie apenas na navegação ou em Server Actions: toda autorização empresarial precisa existir também em RLS.
- Não desative lint, testes ou TypeScript estrito; não use `--force` para contornar incompatibilidades.
- Não grave instruções de sistema, tokens ou dados pessoais no metadata da auditoria.
- Deploys na Vercel ou alterações em ambientes externos exigem aprovação manual do Carlos.

## Convenções

- Node 22 LTS, pnpm 9.15.9 e versões exatas no `package.json`.
- Commits seguem Conventional Commits, como `feat(core): add organization onboarding`.
- Componentes devem ser pequenos, acessíveis e responsivos. Reutilize `src/components` e `cn()`.
- Estados sem dados devem ser explícitos; nunca invente métricas.
