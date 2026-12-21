# Kit de demonstração comercial e validação piloto

## Posicionamento honesto

O Jarvis Core demonstra um fluxo comercial governado: lead com consentimento, qualificação, decisão por agente, política, permissão, limite e risco, aprovação humana, follow-up simulado, custo por agente e conversão sintética.

Não afirmar que IA, WhatsApp real, campanhas ou vendas autônomas estão ativos. A demonstração usa empresas, pessoas, valores e resultados fictícios.

## Roteiro de 5 minutos

### 0:00 a 1:00, problema

“Leads chegam fora do horário, a equipe demora e a oportunidade esfria. Automatizar sem controle cria outro problema: mensagem sem consentimento, gasto sem limite e dados misturados entre empresas.”

Abrir `/app/[slug]/crm/demonstracao-governada` e mostrar o aviso de modo demonstração.

### 1:00 a 2:00, entrada e consentimento

Mostrar Ana e Bruno, com origem e consentimento sintéticos. Mostrar Carla bloqueada porque a origem não prova consentimento. A regra é simples: sem consentimento comprovado, não há follow-up.

### 2:00 a 3:00, governança

Explicar a cadeia: agente propõe, política autoriza o tipo de ação, permissão confirma o papel, limite controla custo, risco define aprovação e kill switch interrompe tudo. Mostrar Diego bloqueado por score insuficiente.

### 3:00 a 4:00, aprovação humana

No estado pendente, mostrar que o agente não aprova a própria ação. Simular aprovação humana e mostrar follow-ups, custo e conversão recalculados. Deixar claro que o botão não grava aprovação nem envia mensagem.

### 4:00 a 5:00, evidência e próximo passo

Mostrar pipeline qualificado, receita simulada, custo por lead qualificado, bloqueios e evidências. Fechar com o caminho seguro: staging, prova RLS A/B, três pilotos convidados, consentimento real e medição antes de qualquer promessa comercial.

## Perguntas e respostas

- **Isso já envia WhatsApp?** Não nesta demonstração. WhatsApp oficial depende de staging, conta da empresa, número, modelos aprovados, consentimento e aprovação.
- **A IA já está ativa?** Não apresentar como ativa. O fluxo atual é determinístico e simulado.
- **Os valores são reais?** Não. Pipeline, receita, custo e conversão são sintéticos.
- **Uma empresa vê dados da outra?** O desenho usa `organization_id` e RLS. A prova real A/B ainda precisa rodar em Supabase staging.
- **Quem aprova gasto ou ação externa?** Pessoa autorizada diferente do solicitante, dentro de política, limite e risco.

## Checklist executável de staging

Local, sem segredos:

```bash
pnpm staging:governance
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --audit-level=high
pnpm secrets:check
pnpm build
```

Com Carlos e projeto staging confirmado:

1. Confirmar projeto exclusivo de staging, backup e ausência de dados de produção.
2. Rodar `pnpm staging:preflight` somente com variáveis no terminal seguro.
3. Revisar `supabase migration list`, `supabase db lint --linked` e `supabase db push --dry-run`.
4. Aplicar migrations somente após revisão humana do dry-run.
5. Executar `supabase/tests/governance_rls.sql` e as provas comerciais A/B com rollback.
6. Manter worker pausado ou `dry_run=true`, registrar evidências e parar se qualquer isolamento falhar.
7. Só depois conectar WhatsApp oficial em ambiente controlado.

## Validação com 3 empresas piloto, sem mensagem fria

### Seleção

- Três empresas convidadas por relação existente, indicação ou inbound com consentimento.
- Uma de serviços locais, uma de saúde/estética ou clínica e uma de varejo/serviços recorrentes.
- Responsável humano nomeado, volume inicial pequeno e processo atual mensurável.
- Nada de listas compradas, scraping ou disparo frio.

### Antes do piloto

- Contrato ou termo simples de piloto, finalidade, dados tratados, retenção e responsável.
- Origem e prova de consentimento de cada lead.
- Política por empresa: ações permitidas, horários, teto diário, aprovadores, kill switch e opt-out.
- Linha de base: tempo médio de primeira resposta, taxa de qualificação, conversão, custo por atendimento e reclamações.

### Durante 14 a 30 dias

- Começar assistido: agente propõe, humano aprova, envio oficial registrado.
- Revisar diariamente bloqueios, aprovações, opt-outs, custo por agente e cruzamento entre empresas.
- Pausar imediatamente se houver consentimento duvidoso, reclamação, custo acima do teto ou evidência de mistura de dados.

### Critérios de sucesso

- Zero cruzamento entre empresas e zero contato sem consentimento.
- Tempo de primeira resposta menor que a linha de base.
- Qualificação e conversão medidas sem inventar atribuição.
- Custo por lead qualificado e por conversão dentro do teto combinado.
- Pelo menos uma empresa disposta a continuar pagando após o piloto.

## Descrição pronta de PR

Título sugerido: `feat(core): add governed commercial demo and pilot kit`

Resumo:

- Adiciona fluxo comercial demonstrável com dados sintéticos realistas.
- Mostra governança por agente, política, permissão, limite, risco, consentimento e kill switch.
- Exige aprovação humana diferente do solicitante para risco alto.
- Registra custo simulado por agente, pipeline, conversão e evidências.
- Adiciona roteiro de demonstração de 5 minutos e plano de validação com 3 pilotos sem mensagem fria.
- Mantém WhatsApp real, IA, gastos e mensagens externas desligados.

Testes: preencher com os resultados reais de format, lint, typecheck, testes, audit, secrets, staging governance e build.

Riscos e limites: migration e RLS ainda precisam de prova em Supabase staging. Produção não está liberada por este PR.

## Push e privatização, somente com Carlos

```bash
git status --short --branch
git diff --stat origin/main...HEAD
git push -u origin fix/p0-governance-demo
```

Depois abrir PR da branch para a branch principal, revisar diff, testes e migrations, e não fazer deploy automático sem aprovação manual.

Para voltar o repositório para privado: GitHub, Settings, Danger Zone, Change repository visibility, Make private e confirmar o nome do repositório. Privatizar não apaga cópias nem histórico já exposto; se alguma credencial real entrou no histórico, rotacionar.
