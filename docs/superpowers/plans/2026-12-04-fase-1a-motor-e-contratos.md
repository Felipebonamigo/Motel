# Fase 1A — Motor de tarifas e contratos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dois pacotes puros, sem banco e sem rede: `@gestor/motor-tarifas` (calcula a conta de hospedagem e valida a tabela de preços) passando nos 48 vetores, e `@gestor/contratos` com o catálogo completo de comandos, permissões, schemas e códigos de erro.

**Architecture:** Funções puras em TypeScript, usadas iguais pelo navegador (prévia) e pela API (valor oficial). O motor recebe tudo por parâmetro, inclusive "agora". Os contratos são dados + schemas Zod; nenhuma regra de negócio que dependa de banco mora aqui.

**Tech Stack:** TypeScript, Vitest, fast-check, Zod.

**Spec:** `docs/especificacao/03-motor-de-tarifas.md` (inteiro) + `docs/especificacao/vetores-tarifa.json` + `docs/especificacao/04-comandos-e-api.md` §1, §3, §3.1, §5 (códigos de erro).

**Depende de:** Fase 0 completa. O código desta fase não usa banco (prova-se com `npm run test:unidade`), mas a Task 4 altera o CI e a Task 6 roda a suíte de integração da Fase 0 para provar que nada quebrou.

## Global Constraints

- **`docs/especificacao/vetores-tarifa.json` não é editado.** Vetor que falha é defeito do código. Se um vetor parecer errado: parar com `NEEDS_CONTEXT` citando o id do vetor e a conta feita à mão.
- Motor puro: sem `Date.now()`, sem `new Date()` sem argumento, sem `fetch`, sem `process`, sem dependência de runtime. `new Date(valor)` e `Date.parse` são permitidos.
- Dinheiro é inteiro em centavos; minuto é inteiro. Arredondamento só por `meiaParaCima`. Nenhum `Math.round`, `toFixed`, `parseFloat`.
- Os tipos públicos são **exatamente** os de `03-motor-de-tarifas.md` §3. Não renomear campo, não acrescentar campo obrigatório.
- Schemas Zod de objeto são estritos (chave desconhecida é erro).
- Sem dependência nova além de `fast-check` (devDependency de `packages/motor-tarifas`) e `zod`.
- Commit ao fim de cada tarefa.

## Review Focus

1. **Estadia que atravessa a meia-noite, a virada de semana e a fronteira semana/fim de semana** → vale a tarifa do instante de entrada (V13–V18).
2. **Processo rodando em outro fuso (`TZ=Asia/Tokyo`, servidor em UTC)** → mesmo resultado (Task 4).
3. **Tabela com conversão em ciclo ou para linha inexistente** → `validarTabela` barra; `calcularConta` lança `CONVERSAO_CICLICA`, nunca entra em laço (Tasks 3 e 5).
4. **Percentual que gera meio centavo** (9990 × 15%) → `meiaParaCima`, 1499 e não 1498 (V32).
5. **`dados` com campo a mais, número com casa decimal, uuid malformado** → 400, nunca chega ao manipulador (Task 7).

---

### Task 1: Pacote do motor, tipos e conversão de fuso

**Files:**
- Create: `packages/motor-tarifas/package.json`, `packages/motor-tarifas/tsconfig.json`
- Create: `packages/motor-tarifas/src/index.ts`, `src/tipos.ts`, `src/tempo.ts`, `src/arredondar.ts`, `src/janela.ts`
- Test: `packages/motor-tarifas/test/tempo.test.ts`, `test/arredondar.test.ts`, `test/janela.test.ts`

**Interfaces:**
- Produces:
  - Todos os tipos de `03-motor-de-tarifas.md` §3 (em `tipos.ts`, reexportados por `index.ts`), incluindo `class ErroTarifa`.
  - `minutoLocal(instanteMs: number, fuso: string): { diaSemana: number; minutoDoDia: number }` — domingo = 0.
  - `meiaParaCima(numerador: number, denominador: number): number` = `Math.floor((2 * numerador + denominador) / (2 * denominador))`.
  - `janelaContem(j: JanelaSemanal, minutoDaSemana: number): boolean` — regra do §4 passo 5.

- [ ] **Step 1: Testes que falham.**

```ts
// tempo.test.ts
test.each([
  ['2026-12-04T15:00:00.000Z', 'America/Sao_Paulo', 5, 720],   // sexta 12:00
  ['2026-12-06T02:30:00.000Z', 'America/Sao_Paulo', 6, 1410],  // sábado 23:30
  ['2026-12-06T02:30:00.000Z', 'America/Manaus',    6, 1350],  // sábado 22:30
  ['2026-12-06T03:00:00.000Z', 'America/Sao_Paulo', 0, 0],     // domingo 00:00 (meia-noite é 0, não 24)
  ['2026-12-06T03:00:00.000Z', 'UTC',               0, 180],
])('%s em %s', (iso, fuso, diaSemana, minutoDoDia) => {
  expect(minutoLocal(Date.parse(iso), fuso)).toEqual({ diaSemana, minutoDoDia })
})
// arredondar.test.ts
test.each([[60000, 100, 600], [149850, 100, 1499], [149849, 100, 1498], [1, 2, 1], [0, 100, 0], [300000, 100, 3000]])(
  'meiaParaCima(%i, %i) = %i', (n, d, r) => expect(meiaParaCima(n, d)).toBe(r))
// janela.test.ts
test.each([
  [{ inicio: 0, fim: 0 }, 5000, true],          // semana inteira
  [{ inicio: 1080, fim: 8280 }, 1080, true],    // início incluso
  [{ inicio: 1080, fim: 8280 }, 8280, false],   // fim excluso
  [{ inicio: 8280, fim: 1080 }, 9000, true],    // cruza a virada da semana
  [{ inicio: 8280, fim: 1080 }, 500, true],
  [{ inicio: 8280, fim: 1080 }, 1080, false],
  [{ inicio: 9960, fim: 240 }, 100, true],
])('%o contem %i = %s', (j, m, r) => expect(janelaContem(j, m)).toBe(r))
```

- [ ] **Step 2:** `npm run test:unidade`. Expected: FAIL (módulos não existem).
- [ ] **Step 3:** Implementar. `minutoLocal` usa um `Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })` com `formatToParts`; mapear `weekday` por tabela `{ Sun: 0, ... }`. Guardar os formatadores em um `Map` por fuso (criar formatador é caro).
- [ ] **Step 4:** `npm run test:unidade` → PASS. `npm run typecheck` limpo.
- [ ] **Step 5: Commit** `feat(motor): tipos, fuso, janela e arredondamento`.

### Task 2: `calcularConta` — caminho básico

**Files:**
- Create: `packages/motor-tarifas/src/calcular.ts`
- Test: `packages/motor-tarifas/test/vetores.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `calcularConta(e: EntradaCalculo): ResultadoCalculo` cobrindo os passos 1–6, 7.2–7.5 e 9 do §4 (sem conversão, sem teto, sem pessoa extra).

- [ ] **Step 1: Teste que falha.** `vetores.test.ts` exatamente como em `03-motor-de-tarifas.md` §5.1: lê `../../../docs/especificacao/vetores-tarifa.json` com `readFileSync` + `JSON.parse`, e um `test.each(json.vetores)` com nome `$id $nome`.
- [ ] **Step 2:** `npm run test:unidade`. Expected: FAIL nos 48 (`calcularConta` não existe).
- [ ] **Step 3:** Implementar os passos na ordem do §4. Estrutura sugerida: `instanteFinal(e)`, `minutoDaSemanaDaEntrada(tabela, entradaMs)` (aplica data especial), `escolherLinha(...)`, `minutosIncluidos(linha, minutoDoDiaDaEntrada)`, `calcularLinha(linha, decorrido, ...)`.
- [ ] **Step 4:** `npm run test:unidade`. Expected: **39 passam; falham só V09, V10, V11, V12, V25, V26, V27, V28, V29** (conversão, teto e pessoa extra, que são a Task 3). Qualquer outro vetor falhando é defeito desta tarefa: corrigir antes de seguir.
- [ ] **Step 5: Commit** `feat(motor): calculo basico de periodo, pernoite e excedente`.

### Task 3: Conversão, teto e pessoa extra

**Files:**
- Modify: `packages/motor-tarifas/src/calcular.ts`
- Test: `packages/motor-tarifas/test/vetores.test.ts` (sem mudança), `test/conversao.test.ts`

**Interfaces:**
- Produces: `calcularConta` completo (passos 7.1, 7.6 e 8).

- [ ] **Step 1: Teste que falha** (`conversao.test.ts`), com tabela mínima montada no teste (uma categoria, linhas `a`, `b`, `c`, `d`, todas com janela `{ inicio: 0, fim: 0 }`):
  - cadeia `a → b → c → d → a` (cada uma com `conversao.aposMin = 1`) e `decorrido = 10` → lança `ErroTarifa` com `codigo === 'CONVERSAO_CICLICA'` (e o teste termina: usar `expect(() => ...).toThrow`, sem timeout).
  - cadeia `a → b → c` com `aposMin = 1`, `decorrido = 10` → `linhaInicialId === 'a'`, `linhaFinalId === 'c'`, `regra === 'conversao'`.
- [ ] **Step 2:** `npm run test:unidade`. Expected: FAIL nesses dois e nos 9 vetores da Task 2.
- [ ] **Step 3:** Implementar 7.1 (recursão com contador de profundidade, máximo 3 saltos), 7.6 (teto: **estritamente maior** troca; igual não troca) e 8 (pessoa extra sobre o preço base da linha **final**).
- [ ] **Step 4:** `npm run test:unidade`. Expected: PASS — **48 de 48 vetores**.
- [ ] **Step 5: Commit** `feat(motor): conversao, teto e pessoa extra`.

### Task 4: Propriedades, fuso do processo e pureza

**Files:**
- Test: `packages/motor-tarifas/test/propriedades.test.ts`
- Modify: `eslint.config.js`, `.github/workflows/ci.yml`

- [ ] **Step 1: Propriedades** (`fast-check`, 200 execuções cada) do §5.2, itens 1, 2, 3 e 5. Gerador: uma categoria; 1 a 3 linhas com janela `{ inicio: 0, fim: 0 }`, só a primeira com `baseAutomatica`; `precoCentavos` 0..100000; `termino` duração 1..1440; `fracaoMin` 1..120; `toleranciaMin` 0..60; excedente fixo 0..20000 ou percentual 0..100; **sem** conversão; `entrada` = instante aleatório em 2026; `agora` = entrada + 0..4320 minutos; `pessoas` 1..6; modo automático.
- [ ] **Step 2:** `npm run test:unidade` → PASS. (Estas propriedades são rede de segurança escrita depois do código; se alguma falhar, é defeito do motor **ou** do gerador: usar o contraexemplo que o fast-check imprime, calcular à mão, e só então decidir.)
- [ ] **Step 3: Fuso do processo.** No CI, acrescentar dois passos: `TZ=UTC npm run test:unidade` e `TZ=Asia/Tokyo npm run test:unidade`. Local (PowerShell): `$env:TZ='Asia/Tokyo'; npm run test:unidade; Remove-Item Env:TZ`. Expected: PASS nos dois.
- [ ] **Step 4: Regra de pureza.** Em `eslint.config.js`, só para `packages/motor-tarifas/src/**`: `no-restricted-syntax` proibindo `CallExpression[callee.object.name='Date'][callee.property.name='now']` e `NewExpression[callee.name='Date'][arguments.length=0]`; `no-restricted-globals` para `fetch` e `process`. Provar: inserir `Date.now()` temporariamente em `calcular.ts`, `npm run lint` (Expected: erro), remover.
- [ ] **Step 5: Commit** `test(motor): propriedades, fuso do processo e regra de pureza`.

### Task 5: `validarTabela`

**Files:**
- Create: `packages/motor-tarifas/src/validar.ts`
- Test: `packages/motor-tarifas/test/validar.test.ts`

**Interfaces:**
- Produces: `interface ProblemaTabela { codigo: CodigoProblemaTabela; severidade: 'erro' | 'aviso'; caminho: string; mensagem: string }` e `validarTabela(t: TabelaPrecos): ProblemaTabela[]`. `caminho` no formato `linhas[0].precoCentavos`. `mensagem` em português, para o dono ler.

- [ ] **Step 1: Teste que falha.** Base = `structuredClone(json.tabelaBase)` dos vetores. Índices: linhas `0 std-2h-semana, 1 std-2h-fds, 2 std-12h-semana, 3 std-pernoite, 4 lux-3h, 5 lux-diaria, 6 lux-1h-promo`; categorias `0 std, 1 lux, 2 sem`.

| Mutação sobre a base | Espera conter |
|---|---|
| nenhuma | **exatamente** `[{ codigo: 'CATEGORIA_SEM_LINHA', severidade: 'aviso', caminho: 'categorias[2]' }]` (comparar sem `mensagem`) |
| `linhas[0].precoCentavos = -1` | `VALOR_INVALIDO` erro em `linhas[0].precoCentavos` |
| `linhas[0].precoCentavos = 10.5` | `VALOR_INVALIDO` |
| `categorias[0].pessoaExtra.percentual = 1001` | `VALOR_INVALIDO` |
| `linhas[0].fracaoMin = 0` | `MINUTOS_INVALIDOS` |
| `linhas[0].janelasEntrada[0].fim = 10080` | `MINUTOS_INVALIDOS` |
| `linhas[0].janelasEntrada = []` | `SEM_JANELA` |
| `linhas[2].baseAutomatica = true` | `BASE_SOBREPOSTA` erro |
| `linhas[1].baseAutomatica = false` | `BASE_COM_BURACO` aviso |
| `linhas[0].conversao.paraLinhaId = 'nao-existe'` | `CONVERSAO_INVALIDA` |
| `linhas[0].conversao.paraLinhaId = 'std-2h-semana'` | `CONVERSAO_INVALIDA` (aponta para si) |
| `linhas[0].conversao.paraLinhaId = 'lux-3h'` | `CONVERSAO_INVALIDA` (outra categoria) |
| `linhas[2].conversao = { aposMin: 900, paraLinhaId: 'std-2h-semana', teto: false }` | `CONVERSAO_INVALIDA` (ciclo) |
| `linhas[2].precoCentavos = 5000` | `CONVERSAO_MAIS_BARATA` aviso |
| acrescentar data especial `{ nome: 'x', inicio: '2026-12-08T12:00:00.000Z', fim: '2026-12-09T12:00:00.000Z', tratarComoDiaSemana: 0 }` | `DATA_ESPECIAL_SOBREPOSTA` |
| `datasEspeciais[0].fim = datasEspeciais[0].inicio` | `DATA_ESPECIAL_SOBREPOSTA` |

- [ ] **Step 2:** `npm run test:unidade`. Expected: FAIL (`validarTabela` não existe).
- [ ] **Step 3:** Implementar conforme §6 (inclusive o algoritmo de sobreposição descrito lá). `validarTabela` nunca lança: entrada malformada vira problema.
- [ ] **Step 4:** `npm run test:unidade` → PASS.
- [ ] **Step 5: Commit** `feat(motor): validacao da tabela de precos`.

### Task 6: Contratos — catálogo, permissões, eventos e erros

**Files:**
- Modify: `packages/contratos/src/permissoes.ts`, `src/erros.ts`, `src/index.ts`
- Create: `packages/contratos/src/eventos.ts`
- Test: `packages/contratos/test/permissoes.test.ts`

**Interfaces:**
- Consumes: versão da Fase 0 (só `motel.configurar`).
- Produces:
  - `PERMISSOES` com **todas** as 28 linhas da tabela de `04-comandos-e-api.md` §3, com os ajustes do §3.1. "todos" = os quatro papéis.
  - `TIPOS_COMANDO: readonly TipoComando[]` (ordem da tabela).
  - `resolverPermissao` com as exceções do §3.1.
  - `TIPOS_EVENTO` = coluna "Evento" da tabela + `'aprovacao.pin_incorreto'`; `type TipoEvento`.
  - `CODIGOS_ERRO` = todos os códigos citados em §1, §2 e §5 de `04-comandos-e-api.md` (inclusive os das "Regras gerais" e `ID_REUTILIZADO`) + os 6 de `CodigoErroTarifa`; `type CodigoErro`.

- [ ] **Step 1: Teste que falha.**

```ts
test('catalogo tem 28 comandos e todo comando tem permissao', () => {
  expect(TIPOS_COMANDO).toHaveLength(28)
  for (const t of TIPOS_COMANDO) expect(PERMISSOES[t].direto.length).toBeGreaterThan(0)
})
test.each([
  ['motel.configurar', 'dono', {}, 'direto'], ['motel.configurar', 'gerente', {}, 'negado'],
  ['tabela.publicar', 'gerente', {}, 'negado'],
  ['estadia.abrir', 'recepcao', {}, 'direto'], ['estadia.abrir', 'camareira', {}, 'negado'],
  ['estadia.lancar_consumo', 'camareira', {}, 'direto'],
  ['estadia.estornar_consumo', 'recepcao', {}, 'aprovacao'], ['estadia.estornar_consumo', 'camareira', {}, 'negado'],
  ['estadia.ajustar', 'recepcao', {}, 'aprovacao'], ['estadia.cancelar', 'recepcao', {}, 'aprovacao'],
  ['estadia.corrigir_entrada', 'gerente', {}, 'direto'],
  ['caixa.movimentar', 'recepcao', { tipo: 'suprimento' }, 'direto'],
  ['caixa.movimentar', 'recepcao', { tipo: 'sangria' }, 'aprovacao'],
  ['caixa.movimentar', 'recepcao', { tipo: 'despesa' }, 'aprovacao'],
  ['caixa.movimentar', 'recepcao', {}, 'aprovacao'],            // dados estranhos: o mais restritivo
  ['caixa.movimentar', 'gerente', { tipo: 'sangria' }, 'direto'],
  ['membro.criar', 'gerente', { papel: 'recepcao' }, 'direto'],
  ['membro.criar', 'gerente', { papel: 'gerente' }, 'negado'], ['membro.criar', 'gerente', { papel: 'dono' }, 'negado'],
  ['membro.criar', 'dono', { papel: 'dono' }, 'direto'],
  ['estadia.trocar_suite', 'recepcao', {}, 'direto'],
  ['suite.iniciar_limpeza', 'camareira', {}, 'direto'], ['suite.bloquear', 'camareira', {}, 'negado'],
])('%s por %s com %o = %s', (tipo, papel, dados, esperado) => expect(resolverPermissao(tipo, papel, dados)).toBe(esperado))
```

- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar. → PASS.
- [ ] **Step 3:** `npm run typecheck`. Expected: **erros** em `apps/api` (faltam manipuladores e schemas para os tipos novos em `Record<TipoComando, ...>`). Nesta tarefa, trocar os dois registros da API e de `ESQUEMAS_DADOS` para `Partial<Record<TipoComando, ...>>`, com o pipeline devolvendo 400 `ENTRADA_INVALIDA` para tipo sem schema. A Fase 1B devolve a exigência de completude (Task 17).
- [ ] **Step 4:** `npm test` → PASS (unidade e integração da Fase 0 continuam verdes).
- [ ] **Step 5: Commit** `feat(contratos): catalogo completo de comandos, permissoes, eventos e erros`.

### Task 7: Contratos — schemas de `dados` de todos os comandos

**Files:**
- Create: `packages/contratos/src/primitivos.ts`, `src/comandos/membro.ts`, `cadastro.ts`, `tabela.ts`, `turno.ts`, `estadia.ts`, `suite.ts`, `src/tabela-precos.ts`
- Modify: `packages/contratos/src/comandos/index.ts` (monta `ESQUEMAS_DADOS`)
- Test: `packages/contratos/test/esquemas.test.ts`

**Interfaces:**
- Produces:
  - Primitivos: `uuid`; `centavos` (inteiro 0..100_000_000); `centavosPositivos` (1..100_000_000); `texto(max)` (aparado, 1..max); `instanteIso` (ISO 8601 UTC com `Z`).
  - `EsquemaConteudoTabela` — Zod de `Omit<TabelaPrecos, 'fuso' | 'congelamentoMin'>`, campo a campo conforme §3 do motor; valida **forma** (tipos, inteiros), não regra de negócio (essa é `validarTabela`). `type ConteudoTabela`.
  - `montarTabela(conteudo: ConteudoTabela, motel: { fuso: string; congelamentoMin: number }): TabelaPrecos`.
  - `ESQUEMAS_DADOS` completo e `type DadosDe<T extends TipoComando>` (inferido).

Regras por comando (campos = coluna `dados` de `04-comandos-e-api.md` §3; todos os `id`/`*Id` são `uuid`, salvo indicação):

| Comando | Regras além do tipo |
|---|---|
| `membro.criar` | `nome` texto(80); `login` casa `^[a-z0-9._-]{3,30}$` **ou** é e-mail; `senhaInicial` 8..72 caracteres; `papel` ∈ PAPEIS |
| `membro.alterar` | pelo menos um entre `papel`, `ativo` |
| `membro.definir_pin` | `pin` casa `^\d{4,8}$` |
| `categoria.salvar`, `suite.salvar`, `produto.salvar`, `motivo.salvar` | `id` opcional; `nome`/`descricao`/`grupo` texto(60); `ordem` inteiro 0..9999; `precoCentavos` centavos; `tipoFiscal` ∈ `mercadoria\|servico`; `motivo.tipo` ∈ os 8 valores do `check` de `motivos.tipo` |
| `tabela.salvar_rascunho` | `conteudo`: `EsquemaConteudoTabela` |
| `turno.abrir` | `fundoTrocoCentavos` centavos |
| `turno.fechar` | `declarado` objeto estrito com `dinheiro`, `pix`, `debito`, `credito`, todos centavos |
| `caixa.movimentar` | `tipo` ∈ `sangria\|suprimento\|despesa`; `valorCentavos` centavosPositivos; `observacao` texto(200) opcional |
| `estadia.abrir` | `linhaId` string 1..80 ou ausente/`null` (**não** é uuid: é o id da linha dentro do documento da tabela); `pessoas` inteiro 1..20; `tipoChegada` ∈ `carro\|moto\|pedestre\|app`; `maioridadeConferida` booleano |
| `estadia.lancar_consumo` | `quantidade` inteiro 1..99 |
| `estadia.alterar_pessoas` | `pessoas` inteiro 1..20 |
| `estadia.ajustar` | `tipo` ∈ `desconto\|acrescimo`; `valorCentavos` centavosPositivos; `observacao` texto(200) opcional |
| `estadia.trocar_suite` | `manterTarifa` booleano |
| `estadia.corrigir_entrada` | `novaEntradaEm` instanteIso |
| `estadia.encerrar` | `totalEsperadoCentavos` centavos; `pagamentos` lista de 0..10 itens `{ id, forma ∈ dinheiro\|pix\|debito\|credito, valorCentavos centavosPositivos, recebidoCentavos centavosPositivos }`; em cada item `recebidoCentavos >= valorCentavos`, e `recebidoCentavos === valorCentavos` quando `forma !== 'dinheiro'`; `id` dos pagamentos distintos entre si |
| `suite.bloquear` | `observacao` texto(200) |

- [ ] **Step 1: Teste que falha.** Para **cada** tipo de comando: um exemplo válido (`safeParse(...).success === true`) e pelo menos dois inválidos tirados da tabela (um deles sempre "campo a mais"). Casos obrigatórios: `estadia.encerrar` com cartão e troco → inválido; com dinheiro e `recebido < valor` → inválido; com `pagamentos: []` → válido; `turno.abrir` com `fundoTrocoCentavos: 10.5` → inválido; `membro.definir_pin` com `'12a4'` → inválido; `tabela.salvar_rascunho` com `conteudo` = `tabelaBase` dos vetores sem `fuso`/`congelamentoMin` → válido; `montarTabela(conteudo, { fuso, congelamentoMin })` devolve objeto `toEqual` à `tabelaBase`.
- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar (conferir a API do Zod instalado na documentação via context7 antes de escrever: objetos estritos, uuid e data ISO mudaram entre majors). → PASS.
- [ ] **Step 3: Commit** `feat(contratos): schemas de dados de todos os comandos`.

### Task 8: Contratos — composição do total da conta

**Files:**
- Create: `packages/contratos/src/conta.ts`
- Test: `packages/contratos/test/conta.test.ts`

**Interfaces:**
- Produces:

```ts
export interface ParcelasConta { hospedagemCentavos: number; consumosCentavos: number[]; ajustes: Array<{ tipo: 'desconto' | 'acrescimo'; valorCentavos: number }> }
export interface TotaisConta { totalHospedagemCentavos: number; totalConsumoCentavos: number; totalAjustesCentavos: number; totalCentavos: number }
export function somarConta(p: ParcelasConta): TotaisConta
```

Única implementação da regra do passo 4 de `estadia.encerrar` (§5). A API (valor oficial) e a tela (prévia) chamam **esta** função; divergência entre as duas vira `TOTAL_DIVERGENTE` sem motivo, por isso ela existe uma vez só.

- [ ] **Step 1: Teste que falha.**

| hospedagem | consumos | ajustes | hospedagem | consumo | ajustes | total |
|---|---|---|---|---|---|---|
| 6000 | [] | [] | 6000 | 0 | 0 | 6000 |
| 6000 | [1500, 800] | [] | 6000 | 2300 | 0 | 8300 |
| 6000 | [1500, 800] | desconto 1000 | 6000 | 2300 | −1000 | 7300 |
| 6000 | [1500, 800] | acréscimo 500, desconto 200 | 6000 | 2300 | 300 | 8600 |
| 6000 | [1500, 800] | desconto 99999 | 6000 | 2300 | −8300 | 0 |
| 0 | [] | [] | 0 | 0 | 0 | 0 |

- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar. → PASS.
- [ ] **Step 3:** `npm run lint`, `npm run typecheck`, `npm test` → tudo verde.
- [ ] **Step 4: Commit** `feat(contratos): composicao do total da conta`. Push.
