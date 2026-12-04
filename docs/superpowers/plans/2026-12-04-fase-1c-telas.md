# Fase 1C — Telas do MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O motel piloto consegue trabalhar uma noite inteira pelo navegador: cadastros, tarifas, caixa, mapa de suítes, entrada, consumo, recebimento, limpeza, relatórios mínimos e auditoria, instalável no celular e no computador.

**Architecture:** SPA React. Leitura direta do Supabase sob RLS com TanStack Query, atualizada por tempo real e por releitura a cada 30 s. Toda escrita passa por `enviarComando`. A prévia da conta usa o mesmo `calcularConta` + `somarConta` do servidor, com o relógio sincronizado ao do servidor. Lógica de tela que faz conta mora em funções puras testadas em unidade; o comportamento da tela é provado por teste de ponta a ponta (Playwright) contra a pilha local.

**Tech Stack:** React, Vite, vite-plugin-pwa, React Router, TanStack Query, supabase-js, Tailwind, shadcn/ui, Zod, Vitest, Playwright.

**Spec:** `docs/especificacao/05-telas-e-fluxos.md` (inteiro) + `docs/especificacao/01-glossario-e-estados.md` §2 e §5 + `docs/especificacao/04-comandos-e-api.md` §3 e §5.

**Depende de:** Fases 0, 1A e 1B completas. As Tasks 9 e 10 (tarifas) ficam mais simples com as respostas do questionário do motel (`docs/descoberta/questionario-do-motel.md`), mas não dependem delas.

## Global Constraints

- **Tela não escreve no banco.** Nenhum `.insert()`, `.update()`, `.delete()`, `.upsert()` ou `.rpc()` do supabase-js em `apps/web`. Escrita = `enviarComando` (regra de lint na Task 4).
- **Tela não calcula dinheiro por conta própria.** Hospedagem = `calcularConta`; total = `somarConta`; formatação = `formatarCentavos`. Nenhum `toFixed`, `parseFloat`, `Number(texto)` em valor monetário.
- **Tela não chama `new Date()` nem `Date.now()`.** "Agora" = `useAgora()` / `agoraSincronizado()`.
- Todo botão que envia comando usa `useComando`/`<BotaoComando>` (desabilita durante o envio). Toda ação com dinheiro ou destrutiva confirma com o valor escrito.
- Toda tela tem os quatro estados de `05-telas-e-fluxos.md` §7: carregando, vazio, erro com "Tentar de novo", sem conexão.
- Status de suíte: rótulo + ícone + cor, da tabela de `01-glossario-e-estados.md` §5. Nunca só cor.
- Papel `camareira` não vê nenhum valor em dinheiro na interface. (É ergonomia; a barreira de segurança é a RLS das tabelas financeiras.)
- Textos em português com acento. Nenhum texto, nome de tela ou arranjo copiado de sistema concorrente.
- Componentes de base: shadcn/ui gerados pelo CLI (`npx shadcn add <componente>`), só os que a tarefa usar. Dependências novas permitidas nesta fase: as que o CLI do shadcn instalar para esses componentes, `lucide-react`, `date-fns`, `@date-fns/tz`, `@axe-core/playwright`. Fixar a versão exata instalada.
- Antes de usar API de biblioteca (React Router, TanStack Query, supabase-js, Tailwind, vite-plugin-pwa), conferir a documentação da versão instalada via context7.
- Cada arquivo de E2E cria o **seu** motel pela fixture `motelNovo` (Task 2). Nenhum E2E depende de outro. Afirmações de valor em dinheiro nos E2E usam suíte **Luxo** (linha `lux-3h`, R$ 150,00, vale a semana inteira): o preço da Standard muda com o dia em que o teste roda.
- Commit ao fim de cada tarefa; `npm run lint`, `npm run typecheck`, `npm run test:unidade` e os E2E da tarefa verdes antes do commit.

## Review Focus

1. **Duplo clique, Enter repetido, ou clique enquanto a rede está lenta** → um único comando enviado (Task 4).
2. **Minuto vira entre a prévia e o clique em Encerrar** → tela mostra o valor novo e pede confirmação de novo; nunca encerra com valor que o operador não viu (Task 15).
3. **Relógio do computador da recepção adiantado ou atrasado** → prévia igual à do servidor, porque usa o desvio medido (Task 3).
4. **Rede cai no meio do turno** → faixa vermelha, botões de comando desabilitados, último estado visível; ao voltar, relê sozinho (Tasks 3 e 20).
5. **Recepcionista digita "50" querendo R$ 50,00 e o sistema entende R$ 0,50** (ou o contrário) → campo de dinheiro tem um comportamento só, da direita para a esquerda, com o valor formatado sempre visível (Task 1).
6. **Nova versão publicada no meio de um recebimento** → aviso "Atualização disponível"; a página nunca recarrega sozinha (Task 20).
7. **Camareira abre o app** → cai em `/limpeza`, sem menu financeiro, sem valores (Tasks 5 e 17).

---

### Task 1: Dinheiro, duração e horário

**Files:**
- Create: `apps/web/src/formato/dinheiro.ts`, `apps/web/src/formato/tempo.ts`, `apps/web/src/componentes/CampoDinheiro.tsx`
- Test: `apps/web/test/unidade/dinheiro.test.ts`, `apps/web/test/unidade/tempo.test.ts`

**Interfaces:**
- Produces:
  - `formatarCentavos(n: number): string` — implementado com aritmética inteira (sem `Intl`, para não depender de espaço especial).
  - `lerCentavos(texto: string): number | null`
  - `digitarCentavos(atual: number, tecla: string): number` — dígito entra pela direita; `Backspace` tira o último; outras teclas não mudam; teto 100_000_000.
  - `formatarDuracao(minutos: number): string`; `formatarHora(iso: string, fuso: string): string` (`HH:MM`); `formatarDataHora(iso, fuso)` (`DD/MM HH:MM`).
  - `<CampoDinheiro valor={number} aoMudar={(n: number) => void} rotulo={string} />` — `inputMode="numeric"`, mostra `formatarCentavos(valor)`, usa `digitarCentavos`.

- [ ] **Step 1: Testes que falham.**

| Função | Entrada | Saída |
|---|---|---|
| `formatarCentavos` | 0 / 5 / 123456 / −1000 / 100000000 | `R$ 0,00` / `R$ 0,05` / `R$ 1.234,56` / `-R$ 10,00` / `R$ 1.000.000,00` |
| `lerCentavos` | `'1.234,56'` / `'12'` / `'12,5'` / `'R$ 0,05'` / `''` / `'abc'` / `'1,234'` / `'-5'` | 123456 / 1200 / 1250 / 5 / null / null / null / null |
| `digitarCentavos` | (0,'5') → (5,'0') → (50,'0') → (500,'0') | 5 → 50 → 500 → 5000 |
| `digitarCentavos` | (5000,'Backspace') / (12,'a') / (99999999,'9') | 500 / 12 / 99999999 |
| `formatarDuracao` | 0 / 59 / 125 / 1500 | `0:00` / `0:59` / `2:05` / `25:00` |
| `formatarHora` | `'2026-12-01T17:00:00.000Z'`, `America/Sao_Paulo` | `14:00` |

- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `feat(web): formato de dinheiro, duracao e horario`.

### Task 2: Dados de demonstração e apoio de E2E

**Files:**
- Create: `scripts/demo.mjs`, `e2e/apoio.ts`, `e2e/apoio.spec.ts`
- Modify: `scripts/semear.mjs` (passa a usar `demo.mjs`)

**Interfaces:**
- Produces:
  - `criarMotelDemo(slug: string): Promise<DadosDemo>` em `scripts/demo.mjs` — só banco local (recusa outro host). Cria: motel; usuários `dono`, `gerente`, `recepcao`, `camareira` com e-mail `` `${papel}.${slug}@exemplo.test` `` e senha `senha-de-teste-123`; PIN `4321` para dono e gerente; categorias Standard e Luxo; suítes `101`–`104` (Standard) e `201`–`202` (Luxo); tabela publicada (a dos vetores, como no cenário da Fase 1B); produtos Água 500, Refrigerante 800, Cerveja 1200; um motivo por tipo.
  - `e2e/apoio.ts`: fixture Playwright `motelNovo` (chama `criarMotelDemo` com slug aleatório `e2e-xxxxxx`) e `entrarComo(page, motel, papel)` (faz login pela tela).
  - `scripts/semear.mjs` = `criarMotelDemo('demo')`, idempotente. Os e-mails seguem o padrão já usado na Fase 0 (`recepcao.demo@exemplo.test`), então `e2e/login.spec.ts` continua valendo sem mudança.

- [ ] **Step 1: E2E que falha** (`apoio.spec.ts`): `entrarComo(page, motelNovo, 'recepcao')` e a página mostra o nome do motel.
- [ ] **Step 2:** `npx playwright test e2e/apoio.spec.ts` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Commit** `test(e2e): motel de demonstracao e apoio`.

### Task 3: Camada de leitura, tempo real, relógio e conexão

**Files:**
- Create: `apps/web/src/dados/consultas.ts`, `dados/tempo-real.ts`, `dados/relogio.ts`, `dados/conexao.ts`, `dados/tipos.ts`
- Test: `apps/web/test/unidade/relogio.test.ts`, `apps/web/test/unidade/tempo-real.test.ts`

**Interfaces:**
- Produces:
  - `chave(motelId: string, tabela: string, ...resto: unknown[])` → `['motel', motelId, tabela, ...resto]` — **toda** query usa esta função; a invalidação por tabela depende disso.
  - Hooks de leitura (um por consulta, todos com `refetchInterval: 30_000`): `useSuites()`, `useCategorias()`, `useEstadiasAbertas()`, `useConsumos(estadiaId)`, `useAjustes(estadiaId)`, `useTabelaPublicada()`, `useTabelaDaEstadia(tabelaPrecoId)` (`staleTime: Infinity`: tabela publicada não muda), `useProdutos()`, `useMotivos(tipo?)`, `useTurnoAberto()`, `useMovimentos(turnoId)`, `usePagamentosDoTurno(turnoId)`, `useLimpezasAbertas()`, `useMembros()`.
    - `useMembros()` são **duas** consultas unidas no navegador por `usuarioId`: `membros` com as colunas `id, motel_id, usuario_id, papel, ativo, tem_pin` (nunca `select('*')`: o grant é por coluna e `pin_hash` não é legível) e `perfis` (`usuario_id, nome`) com `.in('usuario_id', [...])`. Devolve `{ id, usuarioId, nome, papel, ativo, temPin }`.
  - `tipos.ts`: tipos das linhas lidas, em camelCase, convertidos num único lugar (`deLinha`).
  - `calcularDesvio(agoraServidorIso: string, t0: number, t1: number): number` = `Date.parse(agoraServidorIso) − (t0 + t1) / 2` (t0/t1 = relógio local antes e depois da requisição).
  - `agoraSincronizado(): Date`; `useAgora(intervaloMs = 15_000): Date`; `iniciarRelogio()` (mede em `/api/saude` ao abrir e a cada 10 min; falha na medição mantém o desvio anterior).
  - `tabelasAfetadas(mensagem: unknown): string[]` — extrai `tabela` da mensagem de tempo real; `estadias` invalida também `suites`; mensagem malformada → `[]`.
  - `useConexao(): 'conectado' | 'reconectando' | 'sem_conexao'` — regra de `05-telas-e-fluxos.md` §3.

- [ ] **Step 1: Testes que falham.** `calcularDesvio('2026-12-01T17:00:10.000Z', Date.parse('2026-12-01T17:00:00.000Z'), Date.parse('2026-12-01T17:00:02.000Z'))` → `9000`. `tabelasAfetadas({ payload: { tabela: 'estadias' } })` → `['estadias', 'suites']`; `tabelasAfetadas(null)` → `[]`; `tabelasAfetadas({ payload: { tabela: 'consumos' } })` → `['consumos']`.
- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar funções puras e depois os hooks. → PASS.
- [ ] **Step 3: E2E** (`e2e/tempo-real.spec.ts`): duas páginas logadas como recepção no mesmo motel, ambas numa tela provisória que lista `useSuites()` (nome + status); mudar o status de uma suíte por comando enviado direto à API (`request.post('/api/comandos', ...)`, `suite.bloquear`) → a outra página mostra "Manutenção" em até 5 s sem recarregar. Se a Task 16 da Fase 1B ficou `BLOCKED`, o limite deste teste passa a 35 s (releitura periódica) e isso é registrado no ledger.
- [ ] **Step 4: Commit** `feat(web): leitura, tempo real, relogio sincronizado e conexao`.

### Task 4: Envio de comandos na interface

**Files:**
- Create: `apps/web/src/comandos/useComando.ts`, `comandos/BotaoComando.tsx`, `comandos/aprovacao.tsx`
- Modify: `apps/web/src/comandos/mensagens.ts`, `eslint.config.js`
- Test: `apps/web/test/unidade/mensagens.test.ts`, `apps/web/test/unidade/useComando.test.ts`

**Interfaces:**
- Produces:
  - `useComando<T>(tipo: TipoComando): { enviar(dados: unknown): Promise<T | undefined>; enviando: boolean; erro: ErroComando | null; limpar(): void }` — segunda chamada com `enviando === true` é ignorada (devolve `undefined`); em `APROVACAO_NECESSARIA` abre o diálogo de aprovação e reenvia com `id` novo; em `PIN_INVALIDO`/`PIN_BLOQUEADO` mantém o diálogo aberto com a mensagem; sem conexão não envia e define erro `SEM_CONEXAO`.
  - `<BotaoComando>` — botão que recebe o estado de `useComando`; mostra progresso e fica desabilitado enquanto envia ou sem conexão.
  - `CODIGOS_CLIENTE = ['SEM_CONEXAO', 'FALHA_DE_REDE'] as const` em `mensagens.ts` — erros que nascem no navegador (sem rede; `fetch` rejeitou ou a resposta não é JSON), nunca vêm da API e não entram em `CODIGOS_ERRO`.
  - `<ProvedorAprovacao>` + diálogo "Aprovação do gerente": lista de membros ativos `dono`/`gerente` **com `temPin`** (`useMembros`); se nenhum tem PIN, o diálogo diz "Nenhum gerente definiu PIN" e aponta para `/meu-pin`; campo de PIN (`inputMode="numeric"`, `type="password"`, `autoComplete="off"`). O PIN nunca vai para estado global, log ou `localStorage`.
  - `mensagemDoErro(codigo: string): string` — todo código de `CODIGOS_ERRO` tem texto em português para o operador; desconhecido → `Não foi possível concluir (CODIGO)`.

- [ ] **Step 1: Testes que falham.** (a) para todo `c` de `CODIGOS_ERRO` **e** de `CODIGOS_CLIENTE`: `mensagemDoErro(c)` não contém `c` e não é vazio; `mensagemDoErro('XYZ')` = `Não foi possível concluir (XYZ)`. (b) `useComando` com `enviarComando` simulado que demora: duas chamadas a `enviar` seguidas → 1 chamada real. (c) simulado que rejeita com `APROVACAO_NECESSARIA` e depois resolve: o diálogo é pedido uma vez e a segunda chamada vai com `aprovacao` e `id` diferente.
- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar. → PASS.
- [ ] **Step 3: Regra de lint.** Em `apps/web/**`: `no-restricted-syntax` para chamadas de membro `insert`, `update`, `delete`, `upsert`, `rpc` e para `new Date()` sem argumento / `Date.now()` (exceto em `dados/relogio.ts` e `sessao/dispositivo.ts`). Provar com arquivo temporário (Expected: erro), apagar.
- [ ] **Step 4: Commit** `feat(web): envio de comandos, aprovacao por pin e mensagens`.

### Task 5: Casca do aplicativo

**Files:**
- Create: `apps/web/src/casca/Casca.tsx`, `casca/Menu.tsx`, `casca/FaixaConexao.tsx`, `casca/navegacao.ts`, `apps/web/src/estilos/tokens.css`, `apps/web/src/componentes/EstadosDeTela.tsx`, `componentes/StatusSuite.tsx`
- Modify: `apps/web/src/rotas.tsx`, `apps/web/src/telas/Inicio.tsx`
- Test: `apps/web/test/unidade/navegacao.test.ts`, `e2e/casca.spec.ts`

**Interfaces:**
- Produces:
  - `itensDoMenu(papel: Papel): Array<{ rota: string; rotulo: string }>` e `rotaInicial(papel: Papel): string` — derivados da tabela de rotas de `05-telas-e-fluxos.md` §1.
  - `<Carregando />`, `<Vazio texto acao? />`, `<ErroDeLeitura aoTentar />` — os estados obrigatórios.
  - `<StatusSuite status />` — rótulo + ícone + cor de `01-glossario-e-estados.md` §5; tokens `--verde`, `--vermelho`, `--ambar`, `--marrom`, `--azul`, `--cinza` em `tokens.css`, com contraste AA nos temas claro e escuro. Tema escuro é o padrão.
  - Todas as rotas da tabela registradas com `<ExigePapel>`; tela ainda não construída mostra `<Vazio texto="Em construção" />`.

- [ ] **Step 1: Testes que falham.** Unidade: `rotaInicial('camareira')` = `/limpeza`; `rotaInicial('recepcao')` = `/mapa`; `itensDoMenu('camareira')` = só Limpeza; `itensDoMenu('recepcao')` não contém nenhuma rota `/cadastros`, `/relatorios`, `/auditoria`, `/configuracoes`; `itensDoMenu('gerente')` não contém `/configuracoes`. E2E: camareira loga e cai em `/limpeza`; camareira digitando `/caixa` na barra volta para `/limpeza`; recepção cai em `/mapa`; com a rede cortada (`context.setOffline(true)`) aparece "Sem conexão".
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): casca, menu por papel, estados de tela e tokens de status`.

### Task 6: Cadastro de categorias e suítes

**Files:**
- Create: `apps/web/src/telas/cadastros/Suites.tsx`, `apps/web/src/componentes/FormularioCadastro.tsx`
- Test: `e2e/cadastro-suites.spec.ts`

**Interfaces:**
- Produces: `<FormularioCadastro>` — diálogo genérico (campos, validação pelo schema Zod do comando, botão salvar com `useComando`), reutilizado nas Tasks 7 e 8.

- [ ] **Step 1: E2E que falha.** Gerente: cria categoria "Temática"; cria suíte "301" nela; a suíte aparece na lista e, em `/mapa` (ainda provisório: basta a lista da Task 3), como Livre; renomeia para "301A"; tenta criar outra "301A" → mensagem de nome repetido; desativa a suíte → some do mapa e continua na lista como inativa. Recepção não vê a rota.
- [ ] **Step 2:** FAIL → implementar (`categoria.salvar`, `suite.salvar`) → PASS.
- [ ] **Step 3: Commit** `feat(web): cadastro de categorias e suites`.

### Task 7: Cadastro de produtos e motivos

**Files:**
- Create: `apps/web/src/telas/cadastros/Produtos.tsx`, `telas/cadastros/Motivos.tsx`
- Test: `e2e/cadastro-produtos.spec.ts`

- [ ] **Step 1: E2E que falha.** Gerente cria produto "Chocolate", grupo "Frigobar", preço digitando `8`, `5`, `0` → a lista mostra `R$ 8,50`; altera para `R$ 9,00`; desativa. Cria motivo tipo Desconto "Cliente frequente"; ele aparece agrupado sob "Desconto".
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): cadastro de produtos e motivos`.

### Task 8: Equipe, PIN e configurações

**Files:**
- Create: `apps/web/src/telas/cadastros/Equipe.tsx`, `telas/Configuracoes.tsx`, `telas/MeuPin.tsx`
- Test: `e2e/equipe.spec.ts`

- [ ] **Step 1: E2E que falha.** Dono cria membro `{ nome: 'Recepção Noite', login: 'noite', papel: recepcao, senha }`; sai; entra com código do motel + `noite` + senha → cai em `/mapa`. Dono desativa `noite` → novo login mostra erro de acesso. Gerente define o próprio PIN em "Meu PIN" (rota `/meu-pin`, item de menu só para dono e gerente; dois campos iguais, 4–8 dígitos); recepção digitando `/meu-pin` volta para `/mapa`. Gerente não vê opção de criar `gerente`/`dono`. Dono muda "Tolerância de congelamento" para 20 em `/configuracoes` e o valor persiste após recarregar; gerente não acessa `/configuracoes`.
- [ ] **Step 2:** FAIL → implementar (`membro.criar`, `membro.alterar`, `membro.definir_pin`, `motel.configurar`) → PASS.
- [ ] **Step 3: Commit** `feat(web): equipe, pin e configuracoes do motel`.

### Task 9: Tarifas — conversores e editor do rascunho

**Files:**
- Create: `apps/web/src/telas/tarifas/faixas.ts`, `telas/tarifas/Editor.tsx`, `telas/tarifas/FormularioLinha.tsx`, `telas/tarifas/rascunho.ts`
- Test: `apps/web/test/unidade/faixas.test.ts`, `apps/web/test/unidade/rascunho.test.ts`, `e2e/tarifas-editor.spec.ts`

**Interfaces:**
- Produces:
  - `interface Faixa { deDia: number; deHora: string; ateDia: number; ateHora: string }` (dia 0 = domingo; hora `HH:MM`).
  - `janelaDeFaixa(f: Faixa): JanelaSemanal`; `faixaDeJanela(j: JanelaSemanal): Faixa | 'semana_inteira'`; `repetirFaixa(dias: number[], deHora: string, ateHora: string): JanelaSemanal[]` (se `ateHora <= deHora`, termina no dia seguinte).
  - `novoRascunhoDe(conteudo: ConteudoTabela): ConteudoTabela` (cópia profunda); `novoIdDeLinha(conteudo, nome: string): string` (slug único dentro do documento).
  - Editor: carrega o rascunho mais recente; se não há, botão "Editar tabela" cria um a partir da publicada (`tabela.salvar_rascunho`). Salvamento explícito ("Salvar rascunho"), com aviso de alterações não salvas ao sair.

- [ ] **Step 1: Testes que falham.**

| Função | Entrada | Saída |
|---|---|---|
| `janelaDeFaixa` | dom 18:00 → sex 18:00 | `{ inicio: 1080, fim: 8280 }` |
| `janelaDeFaixa` | sex 18:00 → dom 18:00 | `{ inicio: 8280, fim: 1080 }` |
| `janelaDeFaixa` | sáb 22:00 → dom 04:00 | `{ inicio: 9960, fim: 240 }` |
| `faixaDeJanela` | `{ inicio: 0, fim: 0 }` | `'semana_inteira'` |
| `faixaDeJanela` | `{ inicio: 9960, fim: 240 }` | sáb 22:00 → dom 04:00 |
| `repetirFaixa` | `[1, 2]`, `22:00`, `04:00` | `[{ inicio: 2760, fim: 3120 }, { inicio: 4200, fim: 4560 }]` |
| `repetirFaixa` | `[6]`, `22:00`, `04:00` | `[{ inicio: 9960, fim: 240 }]` |
| ida e volta | `faixaDeJanela(janelaDeFaixa(f))` para as três primeiras | igual a `f` |

E2E: dono abre `/cadastros/tarifas`, clica "Editar tabela", muda o preço de "Standard 2h semana" para `R$ 65,00`, salva, recarrega → continua `R$ 65,00` e a tela indica "Rascunho, não publicado". A linha de pernoite mostra sete faixas legíveis ("segunda 22:00 até terça 04:00"…).
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): editor do rascunho da tabela de precos`.

### Task 10: Tarifas — problemas, simulador e publicação

**Files:**
- Create: `apps/web/src/telas/tarifas/Problemas.tsx`, `telas/tarifas/Simulador.tsx`, `telas/tarifas/Publicar.tsx`
- Test: `e2e/tarifas-publicar.spec.ts`

- [ ] **Step 1: E2E que falha.** (a) No rascunho, marcar "usar no modo automático" na linha "Standard 12h semana" → painel Problemas mostra um **erro** de sobreposição e o botão Publicar fica desabilitado; desmarcar → erro some. (b) Simulador: Luxo, automático, entrada hoje 14:00, saída hoje 17:20, 2 pessoas → itens "Luxo 3h R$ 150,00" e "Excedente 1 × R$ 37,50", total `R$ 187,50`. (c) Simulador com 3 pessoas → mais "Pessoa extra R$ 30,00". (d) Publicar → confirmação com o texto "Estadias em andamento continuam na tabela antiga." → depois de confirmar, a tela mostra a versão nova como publicada. (e) Gerente vê o editor e o simulador, mas não o botão Publicar.
- [ ] **Step 2:** FAIL → implementar (`validarTabela` e `calcularConta` rodando no navegador sobre o rascunho; `tabela.publicar`) → PASS.
- [ ] **Step 3: Commit** `feat(web): validacao ao vivo, simulador e publicacao de tarifas`.

### Task 11: Caixa

**Files:**
- Create: `apps/web/src/telas/Caixa.tsx`, `telas/caixa/Movimento.tsx`, `telas/caixa/Fechamento.tsx`, `telas/caixa/resumo.ts`
- Test: `apps/web/test/unidade/resumo-caixa.test.ts`, `e2e/caixa.spec.ts`

**Interfaces:**
- Produces: `resumoDoTurno(turno, pagamentos, movimentos): { porForma: Record<Forma, number>; dinheiroEsperado: number }` — mesma regra de `turno.fechar` (§5), só para exibição quando `fechamento_cego` é falso.

- [ ] **Step 1: Testes que falham.** Unidade: fundo 10000; pagamentos dinheiro 8000, pix 6000, crédito 5000; suprimento 2000, sangria 3000, despesa 500 → `dinheiroEsperado` 16500, `porForma` `{ dinheiro: 8000, pix: 6000, debito: 0, credito: 5000 }`. E2E: recepção abre turno com fundo `R$ 100,00`; faz suprimento `R$ 20,00`; pede sangria `R$ 30,00` → diálogo de aprovação → gerente + PIN `4321` → movimento aparece na lista; PIN errado mostra a mensagem e mantém o diálogo; fecha o turno declarando dinheiro `R$ 90,00` → tela de resultado mostra esperado `R$ 90,00` e diferença `R$ 0,00`. Com `fechamento_cego` ligado (padrão do demo), o saldo esperado **não** aparece antes de fechar.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): caixa, movimentos e fechamento de turno`.

### Task 12: Mapa de suítes

**Files:**
- Create: `apps/web/src/telas/Mapa.tsx`, `telas/mapa/CartaoSuite.tsx`, `telas/mapa/Contadores.tsx`, `telas/mapa/derivados.ts`, `dados/previa.ts`
- Test: `apps/web/test/unidade/derivados.test.ts`, `e2e/mapa.spec.ts`

**Interfaces:**
- Produces:
  - `usePrevia(estadia): { calculo: ResultadoCalculo; totais: TotaisConta } | { erro: string } | null` — `calcularConta` com a tabela **da estadia** (`useTabelaDaEstadia`) + fuso/congelamento do motel (`montarTabela`), `agora = useAgora()`, mais `somarConta` com consumos não estornados e ajustes. Para a camareira devolve `null` sem consultar ajustes.
  - `derivadosDaEstadia(estadia, calculo, agora, congelamentoMin): { decorridoMin: number; excedida: boolean; contaHaMin: number | null; congelamentoEstourado: boolean }`.
  - `contarPorStatus(suites): Record<StatusSuite, number>`.
  - Cartão e grade conforme `05-telas-e-fluxos.md` §3 (ordem, agrupamento por categoria, filtro por status, faixa "Abra o caixa…", navegação por teclado).

- [ ] **Step 1: Testes que falham.** Unidade (`derivadosDaEstadia`, entrada 14:00, `fimPrevisto` 16:00, congelamento 15): agora 15:00 → `{ decorridoMin: 60, excedida: false, contaHaMin: null, congelamentoEstourado: false }`; agora 16:01 → `excedida: true`; conta solicitada 15:50 e agora 16:00 → `contaHaMin: 10`, `congelamentoEstourado: false`; agora 16:06 → `contaHaMin: 16`, `congelamentoEstourado: true`. E2E: 6 cartões com os nomes das suítes, contador "Livres 6"; sem turno aberto aparece "Abra o caixa para registrar entradas"; estadia aberta por comando direto na API em 201 → cartão 201 vira "Ocupada" com `R$ 150,00` e contador "Ocupadas 1", sem recarregar; setas e Enter abrem o painel; Esc fecha.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): mapa de suites com previa ao vivo`.

### Task 13: Painel da suíte — entrada

**Files:**
- Create: `apps/web/src/telas/mapa/Painel.tsx`, `telas/mapa/PainelLivre.tsx`, `telas/mapa/linhas-disponiveis.ts`
- Test: `apps/web/test/unidade/linhas-disponiveis.test.ts`, `e2e/entrada.spec.ts`

**Interfaces:**
- Produces: `linhasDisponiveis(tabela: TabelaPrecos, categoriaId: string, agoraIso: string): Array<{ linha: LinhaTarifa; fimPrevisto: string }>` — linhas da categoria que aceitam entrada agora (tenta `calcularConta` com `agora = entrada`; `LINHA_INDISPONIVEL` exclui).

- [ ] **Step 1: Testes que falham.** Unidade, com a tabela dos vetores e fuso `America/Sao_Paulo` (não usar `2026-12-08`: é data especial tratada como sábado): std em `2026-12-01T17:00:00.000Z` (terça 14:00) → `std-2h-semana` e `std-12h-semana` (sem pernoite, sem fds); std em `2026-12-02T01:30:00.000Z` (terça 22:30) → inclui `std-pernoite`; std em `2026-12-05T17:00:00.000Z` (sábado 14:00) → `std-2h-fds` e não `std-2h-semana`; lux em qualquer um desses instantes → as três linhas lux. E2E: recepção com turno aberto toca na 201, vê as linhas com preço e previsão de saída, escolhe "Luxo 3h", 2 pessoas, registra → cartão vira Ocupada; clicar duas vezes rápido em "Registrar entrada" cria **uma** estadia; com `exigir_maioridade` ligado, o botão fica desabilitado até marcar a caixa; "Bloquear para manutenção" numa suíte livre pede observação e a suíte vira Manutenção.
- [ ] **Step 2:** FAIL → implementar (`estadia.abrir`, `suite.bloquear`, `suite.liberar`; opção "Automático" conforme `modo_cobranca`) → PASS.
- [ ] **Step 3: Commit** `feat(web): painel de entrada`.

### Task 14: Painel da suíte — ocupada

**Files:**
- Create: `apps/web/src/telas/mapa/PainelOcupada.tsx`, `telas/mapa/LancarConsumo.tsx`, `telas/mapa/ContaDetalhada.tsx`
- Test: `e2e/ocupada.spec.ts`

**Interfaces:**
- Produces: `<ContaDetalhada previa consumos ajustes />` — itens do motor com rótulo humano (`base` = nome da linha; `excedente` = "Excedente N ×"; `pessoa_extra` = "Pessoa extra N ×"), consumos, ajustes, total. Reutilizado no recebimento e no recibo.

- [ ] **Step 1: E2E que falha.** Estadia em 201 (Luxo 3h): painel mostra entrada, decorrido e conta `R$ 150,00`; "Lançar consumo": busca "águ", toca 2 vezes em Água e 1 em Cerveja, confirma → conta `R$ 172,00` e três unidades na lista; "Alterar pessoas" para 3 → mais `R$ 30,00`; "Pedir conta" → cartão vira "Conta", painel mostra o contador do congelamento e os botões Receber e encerrar / Prorrogar; ainda é possível lançar consumo; "Prorrogar" → volta a Ocupada.
- [ ] **Step 2:** FAIL → implementar (`estadia.lancar_consumo` um comando por item em sequência, parando no primeiro erro e dizendo quais entraram; `estadia.alterar_pessoas`; `estadia.solicitar_conta`; `estadia.prorrogar`) → PASS.
- [ ] **Step 3: Commit** `feat(web): painel da suite ocupada, consumo e conta`.

### Task 15: Receber e encerrar

**Files:**
- Create: `apps/web/src/telas/mapa/Receber.tsx`, `telas/mapa/pagamentos.ts`
- Test: `apps/web/test/unidade/pagamentos.test.ts`, `e2e/receber.spec.ts`

**Interfaces:**
- Produces (puras):
  - `interface LinhaPagamento { id: string; forma: Forma; valorCentavos: number; recebidoCentavos: number }`
  - `restante(totalCentavos: number, linhas: LinhaPagamento[]): number` (nunca negativo)
  - `trocoTotal(linhas: LinhaPagamento[]): number`
  - `podeEncerrar(totalCentavos: number, linhas: LinhaPagamento[]): boolean` — soma dos valores = total; todo valor > 0; `recebido >= valor`; `recebido === valor` fora de dinheiro; total 0 aceita lista vazia.
  - `paraComando(linhas): DadosDe<'estadia.encerrar'>['pagamentos']`

- [ ] **Step 1: Testes que falham.** Unidade: total 8200, linhas [pix 5000] → `restante` 3200, `podeEncerrar` false; + [dinheiro 3200 recebido 5000] → `restante` 0, `trocoTotal` 1800, `podeEncerrar` true; [crédito 8200 recebido 9000] → false; total 0, [] → true; [pix 9000] para total 8200 → false. E2E (201, Luxo 3h + 2 Água): "Receber e encerrar" mostra total `R$ 160,00`; adicionar Pix `R$ 100,00`; botão "restante" numa linha Dinheiro preenche `R$ 60,00`; digitar recebido `R$ 100,00` → troco `R$ 40,00`; Encerrar só habilita com restante zero; confirmar → troco em destaque, suíte vira Suja. Segundo cenário: interceptar a resposta de `/api/comandos` com `page.route` devolvendo 409 `TOTAL_DIVERGENTE` com `detalhes.totalCentavos = 19750` → a tela mostra "O valor mudou para R$ 197,50", zera a confirmação e só encerra depois de o operador ajustar os pagamentos e confirmar de novo.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): receber e encerrar estadia`.

### Task 16: Ações sensíveis da estadia

**Files:**
- Create: `apps/web/src/telas/mapa/Ajuste.tsx`, `telas/mapa/CorrigirHorario.tsx`, `telas/mapa/CancelarEstadia.tsx`, `telas/mapa/TrocarSuite.tsx`, `telas/mapa/EstornarConsumo.tsx`
- Test: `e2e/acoes-sensiveis.spec.ts`

- [ ] **Step 1: E2E que falha.** Como recepção, com estadia em 201: (a) desconto `R$ 10,00` com motivo → pede aprovação → PIN do gerente → conta cai `R$ 10,00`; (b) estornar 1 consumo com motivo → aprovação → item aparece riscado e sai do total; (c) trocar para 202 (mesma categoria) → sem aprovação; 201 vira Suja, 202 Ocupada com a mesma entrada; (d) trocar para 101 (outra categoria) → pede aprovação e pergunta "manter a tarifa atual ou recalcular pela nova categoria"; (e) corrigir horário de entrada para 30 min antes → aprovação → decorrido aumenta 30 min; (f) cancelar estadia sem consumo, com motivo → aprovação → suíte Suja. Como gerente, as mesmas ações passam sem diálogo de aprovação. Toda ação exige motivo escolhido da lista do tipo certo.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): desconto, estorno, troca, correcao de horario e cancelamento`.

### Task 17: Fila de limpeza

**Files:**
- Create: `apps/web/src/telas/Limpeza.tsx`, `telas/limpeza/ConferirFrigobar.tsx`
- Test: `e2e/limpeza.spec.ts`

- [ ] **Step 1: E2E que falha.** Com 201 Suja (estadia encerrada) e 202 em "Conta" (estadia aberta, conta solicitada): camareira vê 201 na fila com "há N min"; **Iniciar** → 201 passa para "Limpando" no topo; **Concluir** → some da fila e fica Livre no mapa da recepção. Em nenhum ponto da tela aparece `R$`. Na seção "Conferir frigobar" aparece a 202; o botão lista produtos **sem preço**, lança 1 Cerveja, e a conta da recepção aumenta `R$ 12,00`. Suíte `ocupada` (sem conta pedida) **não** aparece para a camareira. Botões com alvo de toque ≥ 44 px (conferir `boundingBox`).
- [ ] **Step 2:** FAIL → implementar as duas seções de `05-telas-e-fluxos.md` §4 (`suite.iniciar_limpeza`, `suite.concluir_limpeza`, `estadia.lancar_consumo`). → PASS.
- [ ] **Step 3: Commit** `feat(web): fila de limpeza e conferencia de frigobar`.

### Task 18: Impressão

**Files:**
- Create: `apps/web/src/impressao/tipos.ts`, `impressao/imprimir.tsx`, `impressao/documentos.ts`, `impressao/impressao.css`
- Test: `apps/web/test/unidade/documentos.test.ts`

**Interfaces:**
- Produces: `DocumentoImpressao` e `LinhaImpressao` de `05-telas-e-fluxos.md` §2; `montarPrevia(...)`, `montarRecibo(...)`, `montarFechamento(...)` (puras, devolvem `DocumentoImpressao`); `imprimir(documento)` — única chamada de `window.print()` do projeto.

- [ ] **Step 1: Testes que falham.** `montarRecibo` para Luxo 3h + 2 Água, pix 100 + dinheiro 60 recebido 100: contém `{ tipo: 'par', esquerda: 'Total', direita: 'R$ 160,00', negrito: true }`, um par por item da conta, um par por pagamento, `Troco` `R$ 40,00`, nome do motel no topo e data/hora no fuso do motel; `JSON.stringify(documento)` **não** contém `placa`, `cpf`, `nome do cliente`. `montarFechamento`: pares esperado/declarado por forma e a diferença. Documento "recibo" traz a linha "Não é documento fiscal".
- [ ] **Step 2:** FAIL → implementar; ligar os botões "Imprimir prévia", "Imprimir recibo", "Imprimir fechamento". → PASS.
- [ ] **Step 3: Commit** `feat(web): impressao de previa, recibo e fechamento`.

### Task 19: Relatórios e auditoria

**Files:**
- Create: `apps/web/src/telas/relatorios/Turnos.tsx`, `telas/relatorios/Dia.tsx`, `telas/relatorios/calculos.ts`, `telas/Auditoria.tsx`, `telas/auditoria/descrever.ts`
- Test: `apps/web/test/unidade/relatorios.test.ts`, `apps/web/test/unidade/descrever.test.ts`, `e2e/relatorios.spec.ts`

**Interfaces:**
- Produces:
  - `limitesDoDia(data: string /* AAAA-MM-DD */, fuso: string): { inicio: string; fim: string }` (com `@date-fns/tz`).
  - `resumoDoDia(estadias, pagamentos, totalSuites): { estadias: number; canceladas: number; faturamentoCentavos: number; porForma: Record<Forma, number>; ticketMedioCentavos: number; giro: string /* uma casa */; hospedagemCentavos: number; consumoCentavos: number }` — ticket médio com `meiaParaCima`; giro = estadias encerradas ÷ suítes ativas, formatado com aritmética inteira.
    `// atalho: agregação no navegador; trocar por view no banco acima de ~2.000 estadias por consulta`
  - `descreverEvento(evento): string` — frase em português para **todo** `TipoEvento`.
  - Auditoria: lista paginada (50 por página), filtros por período, tipo, ator e suíte; mostra ator, aprovador (quando houver) e horário no fuso do motel; `payload` expandível.

- [ ] **Step 1: Testes que falham.** `limitesDoDia('2026-12-01', 'America/Sao_Paulo')` → `{ inicio: '2026-12-01T03:00:00.000Z', fim: '2026-12-02T03:00:00.000Z' }`; `('2026-12-01', 'America/Manaus')` → `04:00`. `resumoDoDia`: 3 encerradas (16000, 6000, 8200), 1 cancelada, 6 suítes → faturamento 30200, ticket médio 10067, giro `0,5`. `descreverEvento` definido para todo item de `TIPOS_EVENTO`, sem devolver o código cru. E2E: depois de uma estadia encerrada e um turno fechado, gerente vê o turno em `/relatorios/turnos` com a diferença, o dia em `/relatorios/dia` com o faturamento, e em `/auditoria` a sequência de eventos da estadia com o nome do operador; filtrar por suíte 201 reduz a lista; recepção não acessa nenhuma das três rotas.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3: Commit** `feat(web): relatorios de turno e do dia, e auditoria`.

### Task 20: PWA, atualização e modo sem conexão

**Files:**
- Create: `apps/web/src/pwa/AvisoAtualizacao.tsx`, `apps/web/public/icones/` (192, 512, maskable)
- Modify: `apps/web/vite.config.ts`
- Test: `e2e/pwa.spec.ts`

- [ ] **Step 1: E2E que falha** (contra `npm run build` + `vite preview`): `manifest.webmanifest` tem `display: 'standalone'`, `lang: 'pt-BR'` e os três ícones; service worker registra; com `context.setOffline(true)` e recarregando, o app abre (shell em cache), mostra a faixa "Sem conexão" e os botões de comando estão desabilitados; nenhuma resposta de `/api/` ou do Supabase vem do cache do service worker (conferir `response.fromServiceWorker()` falso nessas rotas); ao voltar a rede, a faixa some e os dados são relidos sem recarregar.
- [ ] **Step 2:** FAIL → implementar. Aviso "Atualização disponível — Recarregar" com `registerType: 'prompt'`; **nunca** chamar `location.reload()` fora do clique nesse aviso. Ícones: gerar um ícone simples próprio (letra/monograma em fundo sólido); nenhum logotipo de terceiros. → PASS.
- [ ] **Step 3: Commit** `feat(web): pwa instalavel, aviso de atualizacao e modo sem conexao`.

### Task 21: Noite completa pela tela, acessibilidade e entrega ao piloto

**Files:**
- Create: `e2e/noite-completa.spec.ts`, `e2e/acessibilidade.spec.ts`, `docs/operacao/roteiro-do-piloto.md`

- [ ] **Step 1: E2E da noite** (um teste, três contextos de navegador: recepção, camareira, gerente): gerente publica tabela → recepção abre turno → entrada na 201 → consumo → pedir conta → camareira confere frigobar → recepção recebe em duas formas e encerra → camareira limpa → 201 volta a Livre → recepção fecha o turno → gerente vê turno, dia e auditoria. O total recebido na tela é igual ao que aparece no relatório do dia.
- [ ] **Step 2: Acessibilidade.** `@axe-core/playwright` em `/entrar`, `/mapa` (com painel aberto), `/limpeza`, `/caixa`, `/cadastros/tarifas`: zero violações `serious`/`critical`. Viewports: 1366×768 (recepção) e 390×844 (celular) sem rolagem horizontal.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run typecheck`, `npx playwright test` → tudo verde. Push. CI verde. Deploy (`docs/operacao/deploy.md`) e repetir o passo 1 **à mão** no ambiente publicado, com o motel piloto criado por `scripts/criar-motel.mjs`.
- [ ] **Step 4: `docs/operacao/roteiro-do-piloto.md`:** passo a passo para o dono do motel (cadastrar suítes, produtos, equipe, tarifas com o simulador conferindo 5 casos reais da tabela dele, definir PIN), como instalar no celular e no computador, o que fazer se cair a internet (roteador 4G; anotar no papel e lançar depois com "Corrigir horário"), e a regra dos 30 dias em paralelo com o sistema atual, comparando o fechamento de caixa dos dois todo dia.
- [ ] **Step 5: Commit** `test(e2e): noite completa, acessibilidade e roteiro do piloto`. Push.
