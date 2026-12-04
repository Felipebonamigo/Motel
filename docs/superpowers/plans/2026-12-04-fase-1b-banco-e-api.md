# Fase 1B — Banco do MVP e API de comandos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todas as tabelas do MVP com as invariantes I1–I13 provadas por teste, e os 28 comandos funcionando pela API, de abrir o turno a fechar o caixa, sem nenhuma tela.

**Architecture:** Cada comando é um manipulador `(ctx, dados) => resultado` executado dentro de uma transação com o motel fixado. O manipulador trava o que vai alterar (`for update`), aplica as regras de `04-comandos-e-api.md` §5, grava e registra evento. O valor da conta é sempre recalculado no servidor com `calcularConta` + `somarConta`.

**Tech Stack:** Postgres (Supabase local), postgres.js, Hono, Zod, Vitest, `@gestor/motor-tarifas`, `@gestor/contratos`.

**Spec:** `docs/especificacao/02-modelo-de-dados.md` §3–§6 + `docs/especificacao/04-comandos-e-api.md` (inteiro) + `docs/especificacao/01-glossario-e-estados.md` §2–§4.

**Depende de:** Fase 0 e Fase 1A completas.

**Nomes de migration.** A especificação descreve "Migration 0002 — tabelas" como um bloco só. No repositório ele está dividido: `0002_tenancia_e_auditoria.sql` (Fase 0), `0003_cadastros.sql` e `0004_operacao.sql` (esta fase). A "Migration 0003 — tempo real" da especificação é `0005_tempo_real.sql`. O SQL de cada tabela é o da especificação, sem mudança.

## Global Constraints

- O SQL das tabelas é **copiado** de `02-modelo-de-dados.md` §4. Não acrescentar coluna, política, `grant`, trigger ou índice que não esteja lá. Se a tarefa parecer exigir: parar com `NEEDS_CONTEXT`.
- Toda tabela nova segue o molde de RLS do §3, com as variações marcadas no comentário da tabela (`[financeiro]`, `[acrescimo]`).
- Manipulador **nunca** usa `now()` do banco nem `new Date()`: todo instante vem de `ctx.agora`. Colunas com `default now()` recebem valor explícito.
- Manipulador **nunca** faz `update suites set status` direto: só `mudarStatusSuite`.
- Manipulador **nunca** confia em valor em dinheiro vindo de `dados` para calcular conta; `totalEsperadoCentavos` serve só para comparar.
- Todo manipulador chama `ctx.registrarEvento` pelo menos uma vez. `payload` de evento não leva PIN, senha nem token.
- Ordem de travas para evitar impasse: estadia → suíte(s) em ordem crescente de `id` → turno.
- Testes de integração usam `testes/apoio/` (cenário + relógio falso). Cada arquivo de teste cria o **seu** motel; nenhum teste depende de outro.
- Datas de teste: entrada padrão `2026-12-01T17:00:00.000Z` (terça, 14:00 em São Paulo). Não usar `2026-12-08` (é data especial na tabela dos vetores).
- Commit ao fim de cada tarefa; `npm test`, `npm run lint` e `npm run typecheck` verdes antes do commit.

## Review Focus

1. **Recepcionista manda `totalEsperadoCentavos` menor que o devido, ou pagamentos que somam menos** → `TOTAL_DIVERGENTE` / `PAGAMENTO_DIVERGENTE`; a estadia continua aberta (Task 12).
2. **Dois terminais abrem a mesma suíte, ou encerram a mesma estadia, ao mesmo tempo** → um vence, o outro recebe 409; nunca duas estadias abertas nem dois pagamentos (Tasks 9 e 12).
3. **Operador sem PIN tenta aprovar, ou erra o PIN 5 vezes** → bloqueio de 15 min; a contagem fica gravada mesmo com o comando recusado (Task 7).
4. **Preço muda (nova tabela publicada, produto reajustado) com a estadia em andamento** → a estadia fica na tabela da entrada; o consumo fica no preço do lançamento (Tasks 10 e 12).
5. **Camareira lê ou escreve dinheiro** → não lê pagamentos/turnos/ajustes (RLS) e não executa comando financeiro (Tasks 2 e 14).
6. **Falha no meio de um comando** → nenhum efeito parcial: sem estadia órfã, sem suíte em status errado, sem evento (Task 3).

---

### Task 1: Migration de cadastros e cenário de teste

**Files:**
- Create: `supabase/migrations/0003_cadastros.sql`
- Create: `testes/apoio/cenario.ts`, `testes/apoio/isolamento.ts`, `testes/banco/cadastros.test.ts`

**Interfaces:**
- Produces (SQL): `categorias`, `suites`, `tabelas_preco`, `motivos`, `produtos` conforme `02-modelo-de-dados.md` §4.
- Produces (TS):
  - `criarCenario(opcoes?: { modoCobranca?: 'contratado' | 'automatico' | 'ambos'; exigirMaioridade?: boolean; fechamentoCego?: boolean }): Promise<Cenario>` — tudo via `sqlAdmin`.
  - `interface Cenario { motel: { id; slug }; dono; gerente; recepcao; recepcao2; camareira; categorias: { std: string; lux: string }; suites: { S1: string; S2: string; L1: string }; produtos: { agua: string; cerveja: string }; motivos: Record<TipoMotivo, string>; tabelaId: string }`
    - `S1`, `S2` são Standard, `L1` é Luxo, todas `livre`. Produtos: Água 500, Cerveja 1200 centavos. Um motivo ativo por tipo. `gerente` e `dono` com PIN `4321` gravado com `extensions.crypt('4321', extensions.gen_salt('bf', 4))`.
    - Tabela publicada = `tabelaBase` de `docs/especificacao/vetores-tarifa.json` **sem** `fuso`/`congelamentoMin`, **sem** a categoria `sem`, com `categoriaId` `'std'`/`'lux'` trocados pelos uuids das categorias criadas. Os `id` das linhas (`std-2h-semana`…) ficam iguais.
  - `descreverIsolamento(tabelas: string[], preparar: () => Promise<{ A: Cenario; B: Cenario }>): void` — gera, para cada tabela, os testes I9, I10 e I11: usuário de A só lê linhas com `motel_id` de A; `insert`/`update`/`delete` pelo cliente do navegador não alteram nada; `comoServidor(null, ...)` lê 0 linhas; `comoServidor(A, ...)` lê 0 linhas de B.

- [ ] **Step 1: Teste que falha** (`cadastros.test.ts`): `descreverIsolamento(['categorias', 'suites', 'tabelas_preco', 'motivos', 'produtos'], ...)` e mais:
  - **I3:** inserir segunda `tabelas_preco` com `status = 'publicada'` no mesmo motel → rejeita com violação de `tabelas_preco_uma_publicada`.
  - **I4:** `update tabelas_preco set conteudo = '{}'` na publicada → rejeita; mudar `status` de `publicada` para `arquivada` → aceita; alterar `conteudo` de um rascunho → aceita.
  - **I8:** inserir suíte no motel A com `categoria_id` do motel B → rejeita (chave estrangeira).
- [ ] **Step 2:** `npm run test:integracao`. Expected: FAIL (`relation "categorias" does not exist`).
- [ ] **Step 3:** Escrever a migration e os dois arquivos de apoio. `npx supabase db reset`.
- [ ] **Step 4:** `npm run test:integracao` → PASS.
- [ ] **Step 5: Commit** `feat(banco): cadastros, tabela de precos e cenario de teste`.

### Task 2: Migration de operação e invariantes

**Files:**
- Create: `supabase/migrations/0004_operacao.sql`
- Modify: `testes/apoio/cenario.ts`
- Create: `testes/banco/operacao.test.ts`

**Interfaces:**
- Produces (SQL): `turnos`, `estadias`, `consumos`, `ajustes`, `pagamentos`, `movimentos_caixa`, `limpezas` conforme §4.
- Produces (TS, em `cenario.ts`, tudo via `sqlAdmin`, só para testes de banco): `inserirTurno(c, operadorId, fundo?)`, `inserirEstadia(c, suiteId, campos?)`, `inserirPagamento(c, estadiaId, turnoId, forma, valor, recebido)`.

- [ ] **Step 1: Teste que falha** (`operacao.test.ts`): `descreverIsolamento` nas 7 tabelas e mais:

| # | Caso | Espera |
|---|---|---|
| I1 | segunda estadia `aberta` na mesma suíte | rejeita (`estadias_uma_aberta_por_suite`) |
| I2 | segundo turno `aberto` do mesmo operador no motel | rejeita; de **outro** operador aceita |
| I5 | estadia `encerrada` com `total_centavos` ≠ hospedagem + consumo + ajustes | rejeita (`check`) |
| I5 | estadia `encerrada` sem `calculo` | rejeita |
| I6 | pagamento `pix` com `recebido_centavos` > `valor_centavos` | rejeita |
| I6 | pagamento `dinheiro` valor 8000 recebido 10000 | aceita; `troco_centavos` = 2000 |
| I6 | pagamento com `valor_centavos` = 0 | rejeita |
| I7 | `update` e `delete` em `pagamentos`, `ajustes`, `movimentos_caixa` com `sqlAdmin` | rejeita (`somente-acrescimo`) |
| I7 | idem com `comoServidor(A, ...)` | rejeita (sem permissão) |
| I8 | estadia no motel A apontando suíte de B; pagamento em A apontando turno de B | rejeita |
| I13 | cliente da **camareira** lendo `pagamentos`, `turnos`, `ajustes`, `movimentos_caixa` | 0 linhas, com linhas existentes |
| I13 | cliente da **camareira** lendo `suites`, `estadias`, `consumos`, `limpezas` | lê as do seu motel |
| I13 | cliente da **recepção** lendo `pagamentos`, `turnos` | lê |

- [ ] **Step 2:** `npm run test:integracao`. Expected: FAIL (tabelas não existem).
- [ ] **Step 3:** Escrever a migration. `npx supabase db reset`.
- [ ] **Step 4:** `npm run test:integracao` → PASS. Um caso de "rejeita" que passa pelo motivo errado (ex.: coluna obrigatória faltando em vez do `check`) não vale: conferir a mensagem com `toThrow(/nome_da_restricao|somente-acrescimo/)`.
- [ ] **Step 5: Commit** `feat(banco): turnos, estadias, pagamentos e invariantes`.

### Task 3: Arnês de comandos, relógio falso e falhas do pipeline

**Files:**
- Create: `testes/apoio/api.ts`, `apps/api/test/integracao/pipeline.test.ts`
- Modify: `apps/api/src/executar-comando.ts`, `apps/api/src/app.ts`

**Interfaces:**
- Produces:
  - `criarApp(opcoes?: { relogio?: () => Date; manipuladores?: Partial<Record<string, Manipulador<any>>> })` — `manipuladores` substitui/acrescenta entradas **só** para teste.
  - `criarApi(opcoes?): { enviar(usuario, tipo: string, dados: unknown, extra?: { id?: string; aprovacao?: { aprovadorId: string; pin: string }; motelId?: string }): Promise<{ status: number; corpo: any }>; relogio: { definir(iso: string): void; avancar(minutos: number): void; agora(): Date } }` — relógio inicial `2026-12-01T17:00:00.000Z`. `enviar` gera `id` novo quando não informado e usa o motel do usuário.
  - `Contexto.exigirAprovacao()`; conversão `ErroPermissao` → 403, `ErroNegocio` → 409, `ErroTarifa` → 409 com o mesmo `codigo`; mapa de violação de índice único → código (`estadias_uma_aberta_por_suite` → `SUITE_OCUPADA`, `turnos_um_aberto_por_operador` → `TURNO_JA_ABERTO`, `tabelas_preco_uma_publicada` → `TABELA_INVALIDA`); qualquer outra exceção → 500 `ERRO_INTERNO` com `id` aleatório, `console.error` com o mesmo `id`, sem stack na resposta.

- [ ] **Step 1: Teste que falha** (`pipeline.test.ts`), usando manipuladores de teste injetados:

| Caso | Espera |
|---|---|
| manipulador que grava um evento e depois lança `new Error('boom')` | 500 `ERRO_INTERNO` com `erro.id`; resposta não contém `boom`; **nenhum** evento gravado; nenhuma linha em `comandos` |
| manipulador que lança `new ErroNegocio('X', { a: 1 })` | 409 `{ codigo: 'X', detalhes: { a: 1 } }` |
| manipulador que lança `new ErroPermissao('SEM_PERMISSAO')` | 403 |
| manipulador que chama `ctx.exigirAprovacao()`: ator recepção sem aprovação | 403 `APROVACAO_NECESSARIA` |
| idem, ator gerente | 200 |
| manipulador que registra evento | `eventos.ocorrido_em` = instante do relógio falso |
| membro com `ativo = false` | 403 `SEM_PERMISSAO` |
| mesmo `id` de envelope, mesmo ator, mesmo `tipo` | 200 com o resultado gravado da primeira vez; o manipulador não roda de novo |
| mesmo `id` de envelope com `tipo` diferente, ou enviado por outro membro do motel | 409 `ID_REUTILIZADO`; o resultado gravado **não** é devolvido |
| mesmo `id`, mas o ator foi desativado depois | 403 `SEM_PERMISSAO` (papel é conferido antes da idempotência) |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS, com os testes da Fase 0 ainda verdes.
- [ ] **Step 3: Commit** `feat(api): relogio injetavel e tratamento de falhas do pipeline`.

### Task 4: Comandos de cadastro

**Files:**
- Create: `apps/api/src/manipuladores/cadastro.ts`, `apps/api/test/integracao/comandos-cadastro.test.ts`
- Modify: `apps/api/src/manipuladores/index.ts`

**Interfaces:**
- Produces: manipuladores `categoria.salvar`, `suite.salvar`, `produto.salvar`, `motivo.salvar`. Resultado: `{ id }`.

- [ ] **Step 1: Teste que falha.** Para cada um dos quatro: cria sem `id` (200, linha existe, evento com `payload.novo`); altera com `id` (evento com `payload.anterior` e `payload.novo`); `id` inexistente → 409 `NAO_ENCONTRADO`; nome repetido → 409 `NOME_DUPLICADO`; recepção → 403. Específicos: `suite.salvar` com `categoriaId` de outro motel → `NAO_ENCONTRADO`; `suite.salvar` com `ativa: false` em suíte com estadia aberta (inserida via `inserirEstadia`) → `SUITE_OCUPADA`; suíte nova nasce `livre`; `produto.salvar` com `precoCentavos: 0` é aceito.
- [ ] **Step 2:** `npm run test:integracao` → FAIL (400 `ENTRADA_INVALIDA`: tipo sem manipulador). Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): comandos de cadastro`.

### Task 5: Comandos de equipe

**Files:**
- Create: `apps/api/src/auth-admin.ts`, `apps/api/src/manipuladores/membro.ts`, `apps/api/test/integracao/comandos-membro.test.ts`

**Interfaces:**
- Produces: `auth-admin.ts` exporta `criarUsuarioAuth(email, senha): Promise<string>` e `apagarUsuarioAuth(id): Promise<void>` — **único** arquivo que lê `SUPABASE_SERVICE_ROLE_KEY` (regra de lint como a do `postgres`). Manipuladores `membro.criar` (resultado `{ membroId, usuarioId, email }`), `membro.alterar`, `membro.definir_pin`.

- [ ] **Step 1: Teste que falha.**

| Caso | Espera |
|---|---|
| dono cria `{ login: 'maria', papel: 'recepcao' }` | 200; e-mail `maria.<slug>@login.exemplo.test`; login no Auth com esse e-mail e a senha inicial funciona; existem `perfis` e `membros` |
| mesmo `login` de novo | 409 `LOGIN_DUPLICADO` |
| gerente cria `papel: 'gerente'` | 403 `SEM_PERMISSAO` |
| falha ao inserir `membros`/`perfis` depois de criar no Auth (o manipulador recebe `criarUsuarioAuth`/`apagarUsuarioAuth` por parâmetro com padrão real; no teste, passar um `criarUsuarioAuth` que devolve o id de um usuário **já membro** do motel, o que viola `unique (motel_id, usuario_id)`) | `apagarUsuarioAuth` é chamado com esse id; nenhuma linha nova em `membros`/`perfis` |
| ordem dos inserts | `membros` antes de `perfis` (`04-comandos-e-api.md` §6) |
| gerente altera membro `dono` | 403 |
| gerente promove recepção a `gerente` | 403 |
| dono desativa o único dono | 409 `ULTIMO_DONO` |
| dono desativa recepção | 200; comando seguinte dessa recepção → 403 |
| gerente `membro.definir_pin` `{ pin: '4321' }` | 200; `pin_hash` começa com `$2`; `pin_hash <> '4321'`; evento sem o PIN no `payload`; `comandos.resultado` sem o PIN |
| recepção `membro.definir_pin` | 403 |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar seguindo a ordem de `04-comandos-e-api.md` §6. → PASS.
- [ ] **Step 3: Commit** `feat(api): comandos de equipe e pin`.

### Task 6: Turno e movimentos de caixa (caminho direto)

**Files:**
- Create: `apps/api/src/manipuladores/turno.ts`, `apps/api/src/manipuladores/caixa-saldo.ts`, `apps/api/test/integracao/comandos-turno.test.ts`

**Interfaces:**
- Produces:
  - `turnoAbertoDoAtor(ctx): Promise<{ id: string; fundoTrocoCentavos: number }>` — lança `SEM_TURNO_ABERTO`; trava a linha (`for update`).
  - `esperadoPorForma(tx, turnoId): Promise<{ dinheiro: number; pix: number; debito: number; credito: number }>` — regra de `turno.fechar` em §5 (dinheiro = fundo + pagamentos em dinheiro + suprimentos − sangrias − despesas).
  - Manipuladores `turno.abrir` (resultado `{ turnoId }`) e `caixa.movimentar` (resultado `{ movimentoId, dinheiroEsperadoCentavos }` — este campo **não** vai no resultado quando `fechamento_cego`).

- [ ] **Step 1: Teste que falha.**

| Caso | Espera |
|---|---|
| recepção abre turno com fundo 10000 | 200; turno `aberto`, `aberto_em` = relógio |
| abre de novo | 409 `TURNO_JA_ABERTO` |
| recepção2 abre o seu | 200 (um por operador) |
| camareira abre turno | 403 |
| suprimento 2000 pela recepção | 200 direto |
| sangria 3000 pelo gerente (com turno próprio aberto), motivo tipo `sangria` | 200 |
| sangria com motivo tipo `desconto` | 409 `MOTIVO_INVALIDO` |
| sangria sem `motivoId` | 409 `MOTIVO_INVALIDO` |
| sangria maior que o dinheiro esperado | 409 `SALDO_INSUFICIENTE` |
| movimento sem turno aberto | 409 `SEM_TURNO_ABERTO` |
| sangria pela recepção sem aprovação | 403 `APROVACAO_NECESSARIA` (o caminho com PIN é a Task 7) |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): abrir turno e movimentar caixa`.

### Task 7: Aprovação por PIN

**Files:**
- Create: `apps/api/src/aprovacao.ts`, `apps/api/test/integracao/aprovacao.test.ts`
- Modify: `apps/api/src/executar-comando.ts`

**Interfaces:**
- Produces: `verificarAprovacao(motelId, usuarioId, aprovacao, agora, comandoId): Promise<{ ok: true; aprovadorId: string } | { ok: false; codigo: 'SEM_PERMISSAO' | 'PIN_INVALIDO' | 'PIN_BLOQUEADO' }>`, exatamente como `04-comandos-e-api.md` §4 ("Onde roda"). Pipeline: envelope com `aprovacao` → chama antes da transação do comando; `ok: false` → 403 e fim.

- [ ] **Step 1: Teste que falha.** Veículo: `caixa.movimentar` sangria 1000 pela recepção (turno aberto com fundo 10000).

| Caso | Espera |
|---|---|
| PIN certo do gerente | 200; `movimentos_caixa.aprovado_por` = gerente; `eventos.aprovador_id` = gerente; `pin_tentativas` = 0 |
| PIN errado | 403 `PIN_INVALIDO`; nenhum movimento; `pin_tentativas` = 1 **gravado**; 1 evento `aprovacao.pin_incorreto` com `ator_id` = recepção, `entidade_tipo` = 'membro', `entidade_id` = `membros.id` do gerente, sem o PIN |
| `aprovadorId` que não existe no motel | 403 `PIN_INVALIDO`; **nenhum** evento |
| PIN do gerente conferido pela API como papel `app_servidor` | o caso "PIN certo" já prova que `extensions.crypt` funciona com o `grant usage on schema extensions`; se der `permission denied for schema extensions`, a falha é da migration 0001 (Fase 0), não deste código |
| 5 PINs errados seguidos | 5ª resposta `PIN_INVALIDO`; `pin_bloqueado_ate` = relógio + 15 min; `pin_tentativas` = 0 |
| PIN **certo** durante o bloqueio | 403 `PIN_BLOQUEADO`; nenhum movimento |
| `relogio.avancar(16)` e PIN certo | 200 |
| aprovador é a própria recepção, ou a camareira | 403 `PIN_INVALIDO` |
| aprovador é gerente de **outro** motel | 403 `PIN_INVALIDO` |
| aprovador sem PIN definido | 403 `PIN_INVALIDO` |
| ator de outro motel (não é membro) com PIN errado do gerente | 403 `SEM_PERMISSAO`; `pin_tentativas` do gerente **não** muda |
| gerente (decisão `direto`) envia `aprovacao` com PIN errado do dono | 403 `PIN_INVALIDO` (aprovação presente é sempre conferida) |
| nenhuma resposta, evento ou linha de `comandos` contém a string do PIN | conferir com `JSON.stringify` |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): aprovacao por pin com bloqueio`.

### Task 8: Tabela de preços — rascunho e publicação

**Files:**
- Create: `apps/api/src/manipuladores/tabela.ts`, `apps/api/test/integracao/comandos-tabela.test.ts`

**Interfaces:**
- Produces: `tabela.salvar_rascunho` (resultado `{ id, versao }`), `tabela.publicar` (resultado `{ id, versao }`). `carregarTabela(tx, tabelaPrecoId, motel): Promise<TabelaPrecos>` (usa `montarTabela`).

- [ ] **Step 1: Teste que falha.** `conteudoValido` = conteúdo da tabela do cenário.

| Caso | Espera |
|---|---|
| salvar sem `id` | 200; rascunho com `versao` = maior versão do motel + 1 |
| salvar com `id` do rascunho, preço alterado | 200; mesmo `id` e `versao`; conteúdo novo |
| salvar com `id` da publicada | 409 `TABELA_NAO_EDITAVEL` |
| publicar rascunho válido (dono) | 200; rascunho vira `publicada` com `publicada_em` = relógio e `publicada_por`; a anterior vira `arquivada`; existe exatamente 1 publicada |
| publicar pelo gerente | 403 |
| publicar com duas linhas `baseAutomatica` sobrepostas | 409 `TABELA_INVALIDA`; `detalhes` contém problema `BASE_SOBREPOSTA`; a publicada antiga continua publicada |
| publicar com `categoriaId` inexistente ou de categoria inativa | 409 `TABELA_INVALIDA` |
| publicar tabela só com **avisos** (`BASE_COM_BURACO`) | 200 |
| publicar tabela já publicada | 409 `TABELA_NAO_EDITAVEL` |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): rascunho e publicacao da tabela de precos`.

### Task 9: Abrir estadia

**Files:**
- Create: `apps/api/src/manipuladores/estadia-abrir.ts`, `apps/api/src/manipuladores/suite-status.ts`, `apps/api/test/integracao/estadia-abrir.test.ts`

**Interfaces:**
- Produces:
  - `mudarStatusSuite(ctx, suiteId: string, de: StatusSuite[], para: StatusSuite): Promise<{ statusAnterior: StatusSuite }>` — `select ... for update`; suíte inexistente → `NAO_ENCONTRADO`; inativa ou status fora de `de` → `SUITE_INDISPONIVEL`; grava `status` e `status_desde = ctx.agora`.
  - `estadia.abrir` → resultado `{ estadiaId, entradaEm, fimPrevisto, linhaInicialId }`.

- [ ] **Step 1: Teste que falha.** Recepção com turno aberto, relógio no padrão (terça 14:00).

| Caso | Espera |
|---|---|
| `S1`, `linhaId: 'std-2h-semana'`, 2 pessoas | 200; estadia `aberta` com `id` = `dados.id`, `entrada_em` = relógio, `categoria_id` = std, `tabela_preco_id` = publicada, `linha_id` = a informada, `turno_entrada_id` = turno do ator, `aberta_por` = ator; suíte `ocupada`, `status_desde` = relógio; evento `estadia.aberta` com `suite_id`; `fimPrevisto` = `2026-12-01T19:00:00.000Z` |
| `S2` sem `linhaId` (automático) | 200; `linha_id` nulo; `linhaInicialId` = `std-2h-semana` |
| de novo em `S1` | 409 `SUITE_INDISPONIVEL` |
| duas aberturas simultâneas na mesma suíte livre (`Promise.all`, `id` diferentes) | exatamente uma 200 e uma 409; 1 estadia aberta |
| ator sem turno aberto | 409 `SEM_TURNO_ABERTO` |
| motel sem tabela publicada | 409 `SEM_TABELA_PUBLICADA` |
| `exigirMaioridade` e `maioridadeConferida: false` | 409 `MAIORIDADE_NAO_CONFERIDA` |
| motel `automatico` com `linhaId`; motel `contratado` sem `linhaId` | 409 `MODO_COBRANCA_INVALIDO` |
| `S1` com `linhaId: 'std-pernoite'` às 14:00 | 409 `LINHA_INDISPONIVEL` |
| `L1` com `linhaId: 'std-2h-semana'` | 409 `LINHA_INDISPONIVEL` |
| suíte em `manutencao`, `suja` ou inativa | 409 `SUITE_INDISPONIVEL` |
| camareira | 403 |
| em todo caso de erro | nenhuma estadia criada, suíte com o status de antes |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar conforme §5 `estadia.abrir`. → PASS.
- [ ] **Step 3: Commit** `feat(api): abrir estadia`.

### Task 10: Consumo e pessoas

**Files:**
- Create: `apps/api/src/manipuladores/estadia-consumo.ts`, `apps/api/src/manipuladores/estadia-comum.ts`, `apps/api/test/integracao/estadia-consumo.test.ts`

**Interfaces:**
- Produces: `travarEstadiaAberta(ctx, estadiaId): Promise<EstadiaLinha>` (`for update`; `NAO_ENCONTRADO` / `ESTADIA_NAO_ABERTA`), usado por todos os comandos `estadia.*` seguintes. Manipuladores `estadia.lancar_consumo` (`{ consumoId, totalCentavos }`), `estadia.estornar_consumo`, `estadia.alterar_pessoas`.

- [ ] **Step 1: Teste que falha.**

| Caso | Espera |
|---|---|
| recepção lança 2 × Água | 200; consumo com `descricao` 'Água', `preco_unit_centavos` 500, `total_centavos` 1000, `origem` 'recepcao', `lancado_em` = relógio |
| reajustar Água para 900 (`produto.salvar`) e conferir o consumo antigo | continua 500 |
| camareira lança 1 × Cerveja | 200; `origem` 'camareira' |
| lançar depois de `conta_solicitada` | 200 |
| produto inativo | 409 `PRODUTO_INATIVO` |
| estadia encerrada ou cancelada | 409 `ESTADIA_NAO_ABERTA` |
| gerente estorna com motivo tipo `estorno` | 200; `estornado_em`, `estornado_por`, `motivo_estorno_id` preenchidos; a linha **não** some |
| estornar de novo | 409 `CONSUMO_JA_ESTORNADO` |
| recepção estorna sem aprovação / com PIN do gerente | 403 `APROVACAO_NECESSARIA` / 200 |
| estorno com motivo de outro tipo | 409 `MOTIVO_INVALIDO` |
| camareira estorna | 403 |
| `alterar_pessoas` para 3 | 200; evento com `payload` `{ anterior: 2, novo: 3 }` |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): consumo, estorno e pessoas`.

### Task 11: Conta, prorrogação, ajuste e correção de horário

**Files:**
- Create: `apps/api/src/manipuladores/conta-estadia.ts`, `apps/api/src/manipuladores/estadia-conta.ts`, `apps/api/test/integracao/estadia-conta.test.ts`

**Interfaces:**
- Produces:
  - `calcularContaDaEstadia(ctx, estadia): Promise<{ calculo: ResultadoCalculo; totais: TotaisConta }>` — carrega a tabela **da estadia** (`tabela_preco_id`), chama `calcularConta` com `agora: ctx.agora.toISOString()` e `somarConta` com consumos não estornados e ajustes. Única função da API que compõe a conta.
  - Manipuladores `estadia.solicitar_conta`, `estadia.prorrogar`, `estadia.ajustar`, `estadia.corrigir_entrada`. `solicitar_conta` devolve `{ contaSolicitadaEm, totais }`.

- [ ] **Step 1: Teste que falha.** Estadia em `S1`, contratado `std-2h-semana`, entrada no relógio padrão.

| Caso | Espera |
|---|---|
| `solicitar_conta` aos +115 min | 200; `conta_solicitada_em` = relógio; suíte `conta_solicitada`; `totais.totalCentavos` = 6000 |
| de novo | 409 `CONTA_JA_SOLICITADA` |
| `prorrogar` | 200; `conta_solicitada_em` nulo; suíte `ocupada` |
| `prorrogar` sem conta solicitada | 409 `CONTA_NAO_SOLICITADA` |
| gerente: desconto 1000 com motivo tipo `desconto` | 200; `ajustes` com `criado_por` |
| desconto com motivo tipo `acrescimo` | 409 `MOTIVO_INVALIDO` |
| desconto 6001 numa conta de 6000 | 409 `DESCONTO_EXCESSIVO` |
| desconto 6000 numa conta de 6000 | 200 |
| recepção: desconto sem aprovação / com PIN | 403 / 200 com `aprovado_por` = gerente |
| `corrigir_entrada` para 30 min antes, motivo `correcao_horario` | 200; `entrada_em` novo; evento com `payload.anterior` e `payload.novo` |
| `corrigir_entrada` para o futuro | 409 `HORARIO_INVALIDO` |
| `corrigir_entrada` para 25 h antes | 409 `HORARIO_INVALIDO` |
| estadia contratada `std-pernoite` (entrada 22:30 local), `corrigir_entrada` para 20:00 local | 409 `LINHA_INDISPONIVEL` (a linha não vale no horário novo); `entrada_em` não muda |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): pedir conta, prorrogar, ajustar e corrigir horario`.

### Task 12: Encerrar estadia

**Files:**
- Create: `apps/api/src/manipuladores/estadia-encerrar.ts`, `apps/api/test/integracao/estadia-encerrar.test.ts`

**Interfaces:**
- Consumes: `travarEstadiaAberta`, `calcularContaDaEstadia`, `turnoAbertoDoAtor`, `mudarStatusSuite`.
- Produces: `estadia.encerrar` → `{ estadiaId, totalCentavos, calculo, trocoCentavos }`, seguindo os 8 passos de §5.

- [ ] **Step 1: Teste que falha.** Salvo indicação: `S1`, contratado `std-2h-semana`, 2 pessoas, entrada no relógio padrão; "aos +N" = `relogio.avancar(N)` antes de encerrar.

| # | Situação | Envio | Espera |
|---|---|---|---|
| a | aos +125 (dentro da tolerância de 10) | esperado 6000; pix 6000 | 200; total 6000; troco 0; estadia `encerrada`, `saida_em` = relógio, `encerrada_por`, `calculo.regra` = 'normal'; suíte `suja`; 1 pagamento no turno do ator |
| b | aos +131 | esperado 8000; dinheiro valor 8000 recebido 10000 | 200; total 8000; `trocoCentavos` 2000 |
| c | consumos 2 × Água + 1 × Cerveja, aos +125 | esperado 8200; pix 5000 + dinheiro 3200/3200 | 200; `total_hospedagem_centavos` 6000, `total_consumo_centavos` 2200 |
| d | aos +131 | esperado 6000; pix 6000 | 409 `TOTAL_DIVERGENTE`, `detalhes.totalCentavos` = 8000; estadia `aberta`; 0 pagamentos; suíte `ocupada` |
| e | aos +125 | esperado 6000; pix 5000 | 409 `PAGAMENTO_DIVERGENTE`; nada gravado |
| f | conta solicitada aos +115; encerrar aos +128 | esperado 6000 | 200; total 6000 (congelado) |
| g | conta solicitada aos +115; encerrar aos +131 | esperado 8000 | 200; total 8000 (congelamento de 15 min estourou) |
| h | 3 pessoas, aos +60 | esperado 9000 | 200; item `pessoa_extra` 3000 |
| i | desconto 6000 (gerente), aos +60 | esperado 0; `pagamentos: []` | 200; total 0 |
| j | consumo 1 × Cerveja estornado, aos +60 | esperado 6000 | 200; consumo estornado fora do total |
| k | `S2` automático (sem `linhaId`), aos +365 | esperado 12000 | 200; `calculo.regra` = 'conversao'; `calculo.linhaFinalId` = 'std-12h-semana' |
| l | encerrar de novo, envelope novo | — | 409 `ESTADIA_NAO_ABERTA` |
| m | reenviar o **mesmo** envelope do caso a | — | 200 com corpo idêntico; continua 1 pagamento |
| n | ator sem turno aberto | — | 409 `SEM_TURNO_ABERTO` |
| o | publicar tabela nova com `std-2h-semana` a 9999 depois da entrada; aos +60 | esperado 6000 | 200 (estadia fica na tabela da entrada) |
| p | recepção2 (com turno próprio) encerra a estadia aberta pela recepção | esperado 6000 | 200; pagamento em `turno_id` da recepção2 |
| q | dois encerramentos simultâneos da mesma estadia (`Promise.all`, envelopes e ids de pagamento diferentes) | — | uma 200 e uma 409; 1 pagamento |
| r | cartão com `recebidoCentavos` > `valorCentavos` | — | 400 `ENTRADA_INVALIDA` |
| s | camareira | — | 403 |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): encerrar estadia com recalculo no servidor`.

### Task 13: Cancelar estadia e trocar de suíte

**Files:**
- Create: `apps/api/src/manipuladores/estadia-cancelar-trocar.ts`, `apps/api/test/integracao/estadia-cancelar-trocar.test.ts`

- [ ] **Step 1: Teste que falha.**

| Caso | Espera |
|---|---|
| gerente cancela, motivo tipo `cancelamento` | 200; estadia `cancelada`, `saida_em` = relógio, `motivo_cancelamento_id`; suíte `suja`; nenhum pagamento |
| recepção cancela sem aprovação / com PIN | 403 `APROVACAO_NECESSARIA` / 200 |
| cancelar com consumo não estornado | 409 `CANCELAMENTO_COM_CONSUMO` |
| cancelar depois de estornar o consumo | 200 |
| recepção troca `S1` → `S2` (mesma categoria), motivo `troca_suite` | 200; `estadias.suite_id` = S2; S1 `suja`; S2 `ocupada`; `entrada_em`, `linha_id`, `categoria_id` iguais; evento com `payload` `{ de, para }` |
| troca com a estadia em `conta_solicitada` | suíte nova fica `conta_solicitada` |
| troca para suíte não livre | 409 `SUITE_INDISPONIVEL`; nada muda |
| recepção troca `S1` → `L1` sem aprovação | 403 `APROVACAO_NECESSARIA`; nada muda |
| idem com PIN, `manterTarifa: true` | 200; `categoria_id` continua std; `linha_id` igual |
| idem com PIN, `manterTarifa: false` | 200; `categoria_id` = lux; `linha_id` nulo |
| `manterTarifa: false` para outra categoria em motel só `contratado` | 409 `TROCA_EXIGE_MANTER_TARIFA` |
| trocar e depois encerrar aos +60 (caso `manterTarifa: false`, `L1`) | total 15000 (linha `lux-3h`, calculada desde a entrada original) |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): cancelar estadia e trocar de suite`.

### Task 14: Limpeza, bloqueio e liberação

**Files:**
- Create: `apps/api/src/manipuladores/suite.ts`, `apps/api/test/integracao/comandos-suite.test.ts`

- [ ] **Step 1: Teste que falha.**

| Caso | Espera |
|---|---|
| camareira inicia limpeza de suíte `suja` (após estadia encerrada) | 200; suíte `em_limpeza`; `limpezas` com `id` = `dados.id`, `camareira_id`, `iniciada_em` = relógio, `estadia_id` = a estadia encerrada |
| iniciar em suíte `suja` vinda de `suite.liberar` (sem estadia) | 200; `estadia_id` nulo |
| segunda limpeza da mesma suíte depois de outra estadia | `estadia_id` = a estadia mais recente, não a que já tem limpeza |
| iniciar em suíte `livre` ou `ocupada` | 409 `SUITE_NAO_SUJA` |
| concluir | 200; suíte `livre`; `concluida_em` = relógio |
| concluir em suíte que não está `em_limpeza` | 409 `SUITE_INDISPONIVEL` |
| recepção bloqueia suíte `livre` com observação | 200; `manutencao` |
| bloquear suíte `ocupada` | 409 `SUITE_INDISPONIVEL` |
| liberar | 200; suíte `suja` (passa por limpeza antes de vender) |
| camareira bloqueia | 403 |
| sequência inteira da tabela de `01-glossario-e-estados.md` §2 | cada transição permitida funciona; cada par (status, comando) fora da tabela → 409 |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): limpeza, bloqueio e liberacao de suite`.

### Task 15: Fechar turno

**Files:**
- Modify: `apps/api/src/manipuladores/turno.ts`
- Create: `apps/api/test/integracao/turno-fechar.test.ts`

- [ ] **Step 1: Teste que falha.** Turno da recepção com fundo 10000. Durante o turno: estadia encerrada com dinheiro 8000 (recebido 10000); outra com pix 6000; outra com crédito 5000 (usar descontos/consumos para chegar nesses totais, ou linhas diferentes); suprimento 2000; sangria 3000 e despesa 500 (aprovadas com PIN). Uma estadia **continua aberta**.

| Caso | Espera |
|---|---|
| fechar declarando `{ dinheiro: 16000, pix: 6000, debito: 0, credito: 5000 }` | 200; resultado `esperado` = `{ dinheiro: 16500, pix: 6000, debito: 0, credito: 5000 }`, `diferencaCentavos` = −500; turno `fechado`, `fechado_em` = relógio, `declarado` e `esperado` gravados |
| o troco de 2000 **não** entra no esperado | já coberto: 16500 = 10000 + 8000 + 2000 − 3000 − 500 |
| estadia aberta | não impede o fechamento e continua aberta |
| fechar de novo | 409 `SEM_TURNO_ABERTO` |
| abrir novo turno depois | 200 |
| encerrar a estadia que ficou aberta, no turno novo | pagamento entra no turno novo |

- [ ] **Step 2:** `npm run test:integracao` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(api): fechar turno com esperado e diferenca`.

### Task 16: Tempo real

**Files:**
- Create: `supabase/migrations/0005_tempo_real.sql`, `testes/banco/tempo-real.test.ts`

- [ ] **Step 1:** Conferir na documentação atual do Supabase (context7: "Realtime broadcast from database", "realtime.send", "Realtime authorization") a assinatura de `realtime.send` e de `realtime.topic()`, e como o cliente assina canal privado (`config: { private: true }`, `realtime.setAuth`). Registrar no ledger o que foi confirmado.
- [ ] **Step 2: Teste que falha.** (a) cliente da recepção de A assina `motel:<A>` privado, evento `mudou`; um `estadia.abrir` é enviado; a mensagem chega em até 5 s com `payload.tabela` ∈ `{ 'suites', 'estadias' }` e **sem** nenhum outro campo de dado. (b) cliente de usuário de B tenta assinar `motel:<A>` → a assinatura falha ou nunca recebe mensagem em 5 s.
- [ ] **Step 3:** `npm run test:integracao` → FAIL. Escrever a migration (`02-modelo-de-dados.md` §5), `npx supabase db reset`. → PASS.
  Se (a) não passar em 3 tentativas: **não** enfraquecer (b). Parar com `BLOCKED` descrevendo o que a documentação diz; as telas funcionam por releitura a cada 30 s, então a Fase 1C pode seguir sem esta tarefa.
- [ ] **Step 4: Commit** `feat(banco): aviso de mudanca por tempo real`.

### Task 17: Noite completa e completude do catálogo

**Files:**
- Create: `apps/api/test/integracao/noite-completa.test.ts`, `packages/contratos/test/completude.test.ts`
- Modify: `apps/api/src/manipuladores/index.ts`, `packages/contratos/src/comandos/index.ts`

- [ ] **Step 1: Completude.** Voltar `manipuladores` e `ESQUEMAS_DADOS` para `Record<TipoComando, ...>` (sem `Partial`). Teste: todo item de `TIPOS_COMANDO` tem schema e manipulador. `npm run typecheck` → limpo.
- [ ] **Step 2: Teste da noite** (um único `test`, em sequência, com o relógio falso): recepção abre turno (fundo 10000) → abre `S1` contratado e `L1` automático → lança 2 × Água em `S1` → `solicitar_conta` em `S1` aos +115 → camareira lança 1 × Cerveja em `S1` (conferência do frigobar) → recepção encerra `S1` aos +120: total **8200** em dinheiro, recebido 10000, troco 1800 → camareira inicia e conclui limpeza de `S1` → `S1` está `livre` → recepção abre `S1` de novo → gerente cancela essa estadia (motivo) → recepção encerra `L1` aos +200 do início: `lux-3h` 15000 + 1 fração de 25% (3750) = **18750**, crédito → recepção fecha o turno declarando dinheiro 18200, crédito 18750 → `esperado.dinheiro` = 18200, `diferencaCentavos` = 0.
  Conferir no fim: sequência de `eventos.tipo` do motel na ordem esperada; todo evento com `ator_id`; nenhuma suíte `ocupada` sem estadia aberta e nenhuma estadia aberta em suíte não ocupada (`select` cruzado); `acessos` tem uma linha por requisição.
- [ ] **Step 3:** `npm test` → PASS.
- [ ] **Step 4: Mapa de invariantes.** Criar `docs/operacao/invariantes.md` com uma linha por invariante I1–I13 apontando o arquivo e o nome do teste que a prova (achar com busca por `I1`…`I13` nos testes). Invariante sem teste = tarefa não concluída.
- [ ] **Step 5: Commit** `test(api): noite completa e completude do catalogo`. Push.
