# Segurança e isolamento

## Controles implementados

- RLS habilitado em todas as tabelas públicas da fundação e do CRM, além do bucket privado de logotipos.
- Organizações suspensas ou arquivadas deixam de autorizar seus membros nas funções de RLS.
- Vínculo empresarial obrigatório e chaves estrangeiras com regras de exclusão explícitas.
- Sessão SSR em cookies e validação do usuário no servidor.
- Permissões centralizadas e repetidas como policies no banco.
- Funções `security definer` com `search_path` vazio, privilégios revogados e escopo mínimo.
- Auditoria criada por triggers; usuários autenticados não recebem `INSERT` em `activity_logs`.
- Colunas sensíveis, como `owner_id` e `organization_id`, não recebem privilégio de atualização.
- Execuções e atividades automáticas usam chaves únicas por organização, com origem imutável.
- Cadeias têm profundidade máxima e não repetem uma regra já visitada.
- Headers contra MIME sniffing, clickjacking e acesso desnecessário a recursos do dispositivo.
- Variáveis públicas validadas com Zod e verificação de padrões de segredo no CI.

## Modelo de ameaça resumido

O principal risco é acesso horizontal: um usuário autenticado trocar um identificador e alcançar dados de outra empresa. Isso é bloqueado por RLS baseada em `auth.uid()` e reforçado por filtros explícitos nas mutações. Outro risco é elevação de papel; a linha `owner` não pode ser alterada pelas policies comuns e a propriedade não é uma coluna gravável pelo papel `authenticated`.

## Operação

- Nunca copie `service_role` para Vercel como `NEXT_PUBLIC_*`.
- Revise policies com dois usuários de organizações diferentes antes de cada release que altere banco.
- Habilite MFA para administradores do Supabase e da Vercel.
- Configure CSP com nonce quando integrações externas forem introduzidas; a versão atual evita scripts e imagens externas da aplicação.

## Limitações da revisão atual

O teste SQL comportamental do CRM requer um Supabase local com ao menos um perfil semeado. Uma matriz ampliada com todos os papéis continua recomendada antes da produção. Rate limiting de autenticação depende do Supabase; endpoints próprios futuros precisarão de limitação dedicada.
