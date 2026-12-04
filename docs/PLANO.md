# Gestor de Motel — plano mestre

> Comece por aqui. Este arquivo diz o que existe, em que ordem executar, com qual modelo, e onde parar para um humano ou um modelo mais forte olhar.
> As decisões difíceis já foram tomadas e estão escritas. Quem executa **não decide arquitetura**: segue o plano, prova com teste, e para quando o plano não cobre.

## 1. Mapa dos documentos

| Documento | Para quê | Quem lê |
|---|---|---|
| `CLAUDE.md` (raiz) | Regras do projeto para qualquer sessão | todo executor, automaticamente |
| `docs/superpowers/specs/2026-12-04-gestor-motel-design.md` | O porquê: objetivos, arquitetura, decisões D1–D15, riscos, custos | humano (aprovar) e modelo forte |
| `docs/especificacao/01-glossario-e-estados.md` | Vocabulário e máquinas de estado | todo executor |
| `docs/especificacao/02-modelo-de-dados.md` | SQL das tabelas, RLS, invariantes I1–I13 | Fases 0 e 1B |
| `docs/especificacao/03-motor-de-tarifas.md` + `vetores-tarifa.json` | Algoritmo de preço e 48 casos conferidos | Fase 1A |
| `docs/especificacao/04-comandos-e-api.md` | Os 28 comandos, permissões, regras e erros | Fases 0, 1A, 1B |
| `docs/especificacao/05-telas-e-fluxos.md` | Rotas, telas e comportamento | Fase 1C |
| `docs/superpowers/plans/*.md` | Passo a passo executável, tarefa por tarefa | executor |
| `docs/roteiro/fases-2-a-6.md` | O que vem depois do MVP (ainda sem plano detalhado) | modelo forte, na hora certa |
| `docs/descoberta/questionario-do-motel.md` | Perguntas para o dono do motel piloto | humano |
| `docs/pesquisa/*.md` | Base das decisões (operação, LGPD, hardware, stack, fiscal). **Fora do git** (o repositório é público e a pesquisa cita concorrentes): existe só na máquina do dono do projeto | consulta |
| `docs/descoberta/respostas/` | Respostas do motel piloto ao questionário. **Fora do git**: são dados comerciais de um terceiro | humano e modelo forte |

Hierarquia quando dois documentos discordam: **especificação > plano > pesquisa**. Discordância encontrada = parar com `NEEDS_CONTEXT`, não escolher.

## 2. Ordem de execução

```
[humano] aprovar o design  ─┐
[humano] questionário (bloco A) ─┤
                                 ▼
Fase 0  Fundação ──► Fase 1A  Motor + contratos ──► Fase 1B  Banco + API ──► Fase 1C  Telas ──► Piloto (30 dias em paralelo)
                                                                                   ▲
                                              [humano] questionário (bloco B) ─────┘
                                                                                                └──► Fase 6 (automação) ──► Fases 2, 3, 4, 5 (roteiro; cada uma começa com modelo forte)
```

| Fase | Plano | Tarefas | Entrega que dá para ver |
|---|---|---|---|
| 0 | `plans/2026-12-04-fase-0-fundacao.md` | 8 | Login funcionando no endereço publicado; isolamento entre motéis provado por teste |
| 1A | `plans/2026-12-04-fase-1a-motor-e-contratos.md` | 8 | 48 de 48 vetores de preço passando |
| 1B | `plans/2026-12-04-fase-1b-banco-e-api.md` | 17 | Uma noite inteira (entrada → consumo → conta → pagamento → limpeza → caixa) pela API, em teste |
| 1C | `plans/2026-12-04-fase-1c-telas.md` | 21 | A mesma noite pela tela, no celular e no computador |

As fases são sequenciais: cada uma começa com a anterior revisada (seção 4).

## 3. Como executar com modelos mais simples

**Uma fase por vez, uma tarefa por vez.** Em cada sessão:

1. Abrir a sessão na pasta do repositório.
2. Escolher o modelo executor (tabela abaixo).
3. Pedir: `Execute o plano docs/superpowers/plans/<arquivo>.md com superpowers:subagent-driven-development, a partir da primeira tarefa não concluída.` (Sem a ferramenta de subagentes: `superpowers:executing-plans`.)
4. O executor marca as caixas (`- [x]`) no próprio plano, faz commit por tarefa e termina com `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT` ou `BLOCKED`.
5. No fim da fase: revisão por modelo forte (seção 4) antes de começar a próxima.

### Qual modelo em qual tarefa

Padrão: **Sonnet**. As exceções:

| Onde | Modelo | Por quê |
|---|---|---|
| Fase 0 — Tasks 3, 4, 5 (RLS, `comTenant`, pipeline) | Sonnet, com revisão **forte** logo depois de cada uma | É a base de segurança de tudo |
| Fase 1A — Tasks 2, 3 (motor) | Sonnet | Os vetores dizem na hora se está certo |
| Fase 1B — Tasks 1, 2 (migrations), 7 (PIN), 12 (encerrar) | Sonnet, com revisão **forte** logo depois de cada uma | Dinheiro, autorização e invariantes |
| Fase 1C — Tasks 1, 6, 7, 18 (formato, cadastros simples, impressão) | Haiku serve | Mecânico, com teste exato |
| Qualquer tarefa que terminou em `BLOCKED` ou `NEEDS_CONTEXT` | **forte** | Regra do projeto: três falhas, sobe o modelo |
| Detalhar qualquer fase de 2 a 6 | **forte** | É desenho, não execução |

"Forte" = o modelo mais capaz disponível (classe Opus/Fable).

### O que o executor faz quando trava

| Situação | Ação |
|---|---|
| Teste não falha quando deveria falhar | O teste está errado. Corrigir o teste antes de implementar. |
| Vetor de tarifa falha | Defeito do código. O arquivo de vetores não é editado. Dúvida real sobre o vetor → `NEEDS_CONTEXT` com a conta feita à mão. |
| O plano pede algo que a especificação contradiz | `NEEDS_CONTEXT`, citando os dois trechos. |
| A tarefa parece exigir mudança architectural (lista no `CLAUDE.md`) que o plano não dita | `NEEDS_CONTEXT`. |
| Biblioteca com API diferente da que o plano supõe (versões muito novas) | Conferir a documentação (context7), adaptar **só a forma**, registrar no ledger. Se mudar comportamento → `NEEDS_CONTEXT`. |
| Três tentativas falharam na mesma tarefa | `BLOCKED`, com o que tentou e o erro exato. Não tentar a quarta. |
| Passo marcado `[HUMANO]` | Parar e pedir. Nunca criar conta, colar senha ou publicar por conta própria. |

**Ledger:** `docs/ledger.md`, criado na primeira necessidade. Uma linha por decisão pequena tomada na execução (`AAAA-MM-DD | fase/tarefa | o que | por quê`). É o que a revisão forte lê primeiro.

## 4. Portões de revisão (modelo forte)

No fim de cada fase, uma sessão com o modelo forte:

1. `npm test`, `npm run lint`, `npm run typecheck` (e `npx playwright test` a partir da Fase 0) — rodar e ler a saída.
2. Revisar o diff da fase contra a seção **Review Focus** do plano e contra a especificação (`/code-review` no nível alto serve).
3. Ler o ledger da fase.
4. Corrigir ou devolver tarefas; só então liberar a fase seguinte.

Perguntas fixas de cada portão:

| Fase | A revisão precisa responder "sim" a |
|---|---|
| 0 | Existe algum caminho em que a API lê ou escreve sem `comTenant`? (resposta esperada: não) O teste do pooler real passou em produção? |
| 1A | 48 de 48 vetores? Suíte passa com `TZ=UTC` e `TZ=Asia/Tokyo`? O arquivo de vetores está idêntico ao original (`git diff` vazio)? |
| 1B | Cada invariante I1–I13 tem teste apontado em `docs/operacao/invariantes.md`? Algum manipulador usa `now()`/`new Date()` ou altera `suites.status` fora de `mudarStatusSuite`? |
| 1C | Existe alguma escrita direta no banco em `apps/web`? A noite completa passa no ambiente publicado, feita à mão? |

## 5. O que depende de humano

| Quando | O quê |
|---|---|
| **Antes de qualquer código** | Ler e aprovar o design (`docs/superpowers/specs/...-design.md`), em especial a seção 11 (decisões propostas que não foram combinadas). |
| **Antes de qualquer código** | Levar o bloco A do questionário ao dono do motel. A pergunta A1 (automação presa ao sistema atual) pode mudar a ordem das fases. |
| Fase 0, Task 1 | Instalar Docker Desktop, Node 24 e Git; escolher a pasta definitiva do repositório. |
| Fase 0, Tasks 7–8 | Ligar *secret scanning* e *push protection* no repositório (que é **público**, por decisão de 2026-12-04); criar um repositório **privado** separado só para o backup; projeto Supabase (região São Paulo, plano grátis para começar); confirmar que o plano da Hostinger roda aplicativo Node.js e apontar o domínio; guardar as chaves num gerenciador de senhas; definir a senha do papel `app_servidor`; cadastrar os segredos do backup. |
| Antes da Fase 1C / piloto | Bloco B do questionário (tabela de preços real e cinco casos conferidos). |
| Durante o piloto | 30 dias em paralelo com o sistema atual; comparar o fechamento de caixa dos dois todo dia; roteador com chip 4G instalado. |
| Antes de vender ao segundo motel | Advogado (termos, privacidade, acordo de tratamento de dados), contador, CNPJ, acordo de indicação por escrito, nome e marca. |

## 6. Portões que podem mudar o plano

| Resposta | Efeito |
|---|---|
| A1, A2, D5, D6: que automação existe, de quem são as placas, que protocolo falam | **Já decidido (2026-12-04): o sistema vai controlar portão, energia e sensores; a Fase 6 é a primeira depois do MVP.** As respostas definem o *como*: usar as placas instaladas (se forem do motel e documentadas) ou instalar placas de relé comuns. Até a Fase 6 ficar pronta, o piloto roda em paralelo e o sistema atual segue ligado. |
| A6: o motel emite nota fiscal em toda venda | Fase 3 antes de desligar o sistema atual; durante o piloto em paralelo, a nota continua saindo pelo sistema atual. |
| B: alguma regra de preço não cabe no motor v1 | Mudança de motor = architectural: modelo forte, vetores novos, depois execução. |
| Fase 0, Task 8: `POOLER OK` não sai no pooler real | Para tudo. A decisão D6 do design (motel fixado por transação) precisa ser revista por modelo forte. |
| Fase 0, Task 1: o conjunto de versões não instala | Recuar uma major no pacote conflitante e registrar no ledger (já previsto na tarefa). |

## 7. Custos mensais enquanto é só o piloto

Resumo; a conta completa e as fontes estão no design, seção 7.

| Item | Valor aproximado | Observação |
|---|---|---|
| Supabase grátis | R$ 0 | Serve para desenvolver e para o piloto em paralelo, **com o backup diário da Fase 0 funcionando**. Conferir quantos projetos grátis a conta já usa |
| Supabase Pro | US$ 25 | Passa a valer no dia em que o motel desligar o sistema antigo, ou no segundo cliente |
| Hostinger | já contratada | API e telas num aplicativo Node só |
| Domínio | ~R$ 40/ano | — |
| Fiscal (Fase 3) | a partir de ~R$ 95 | por CNPJ, com franquia de documentos |
| Automação (Fase 6) | a orçar | placas de relé e eletricista, por motel |

Preço inicial decidido: **R$ 299,90 por mês** por motel. Um cliente cobre o Supabase Pro; fiscal e implantação de automação precisam de preço à parte (roteiro, Fase 4).

## 8. Fora deste plano, de propósito

- Copiar qualquer coisa do sistema atual do piloto (tela, texto, nome, relatório). Olhar para entender a operação, sim; reproduzir, não.
- Guardar dado de hóspede. O MVP não tem cadastro de cliente, placa, CPF nem imagem.
- Operar sem internet (Fase 5), emitir nota (Fase 3), acionar hardware (Fase 6), cobrar assinatura (Fase 4).
