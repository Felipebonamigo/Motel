# Fase 0 — Fundação Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repositório funcionando de ponta a ponta com um comando real (`motel.configurar`), login, isolamento entre motéis provado por teste, CI e deploy.

**Architecture:** Monorepo npm workspaces. SPA React/Vite lê do Supabase sob RLS e escreve por `POST /api/comandos` numa API Hono, que abre uma transação por comando com o motel fixado (`comTenant`). Três papéis de banco: navegador só lê, API falha-fechada, `postgres` só em migration.

**Tech Stack:** Node 24, npm workspaces, TypeScript, Vitest, ESLint, Prettier, React, Vite, vite-plugin-pwa, React Router, TanStack Query, Tailwind, Zod, Hono, postgres.js, Supabase (CLI, Postgres, Auth), Playwright, GitHub Actions, Hostinger (aplicativo Node.js).

**Spec:** `docs/superpowers/specs/2026-12-04-gestor-motel-design.md` + `docs/especificacao/02-modelo-de-dados.md` (§1–§4) + `docs/especificacao/04-comandos-e-api.md` (§1–§4, §7).

## Global Constraints

- Versões exatas (sem `^`/`~`) da tabela em `docs/pesquisa/06-07-stack.md` §1. Lockfile commitado.
- `"type": "module"` em todos os `package.json`. TypeScript `strict: true`, `noUncheckedIndexedAccess: true`.
- Identificadores de domínio em português sem acento; glossário em `docs/especificacao/01-glossario-e-estados.md`.
- Dinheiro: inteiro em centavos. Nenhum `parseFloat`/`toFixed` fora de `formatarCentavos`.
- O cliente `postgres` só é importado em `apps/api/src/banco.ts` e em `testes/apoio/`.
- Nenhuma política/grant de escrita para `authenticated`.
- Dados de teste fictícios; domínio de e-mail de teste `@exemplo.test`.
- Supabase CLI v3: alvo remoto com `--remote`; `--linked`/`--project-id` estão obsoletos. Comandos interativos com `--yes`. Na dúvida, `--help` do comando manda.
- Shell dos comandos abaixo: PowerShell. Docker Desktop precisa estar aberto para `npx supabase start`.
- Commit ao fim de cada tarefa, mensagem em português com prefixo convencional.

## Review Focus

1. **Requisição com `motelId` de um motel em que o usuário não é membro** → 403 `SEM_PERMISSAO`, nenhuma linha lida ou escrita (teste na Task 5).
2. **Mesmo comando enviado duas vezes (duplo clique, reenvio)** → um único efeito, mesmo resultado (Task 5).
3. **Token expirado ou adulterado** → 401, sem tocar o banco (Task 5).
4. **Código que esquece `comTenant` e usa a conexão crua** → não lê nada (Task 4).
5. **Login digitado com espaços/maiúsculas, ou sem `@`** → normalizado para o e-mail sintético correto (Task 6).

---

### Task 1: Esqueleto do monorepo e ferramentas

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.gitignore`, `.env.example`, `vitest.workspace.ts`
- Create: `packages/contratos/package.json`, `packages/contratos/tsconfig.json`, `packages/contratos/src/index.ts`, `packages/contratos/test/papeis.test.ts`

**Interfaces:**
- Produces: `@gestor/contratos` exporta `PAPEIS = ['dono','gerente','recepcao','camareira'] as const` e `type Papel = (typeof PAPEIS)[number]`. Scripts raiz: `test`, `test:unidade`, `test:integracao`, `lint`, `typecheck`, `format`.

- [ ] **Step 1: Pré-requisitos.** Rodar `node -v` (esperado `v24.*`), `git --version`, `docker --version`. Se `docker` falhar: parar com `BLOCKED: instalar Docker Desktop` (ação humana).
- [ ] **Step 2: `git init`** (se ainda não for repositório) e primeiro commit só com o que já existe (`docs/`, `CLAUDE.md`): `git add -A; git commit -m "docs: design, especificacao e planos"`.
- [ ] **Step 3: `package.json` raiz** com `"private": true`, `"workspaces": ["apps/*", "packages/*"]`, `"engines": { "node": ">=24" }` e os scripts: `"test": "vitest run"`, `"test:unidade": "vitest run --project unidade"`, `"test:integracao": "vitest run --project integracao"`, `"lint": "eslint ."`, `"typecheck": "tsc -b"`, `"format": "prettier --write ."`. DevDependencies (versões exatas da pesquisa): `typescript`, `vitest`, `eslint`, `typescript-eslint`, `prettier`, `supabase`.
- [ ] **Step 4: `vitest.workspace.ts`** com dois projetos: `unidade` (inclui `packages/*/test/**/*.test.ts`, `apps/*/test/unidade/**/*.test.{ts,tsx}`) e `integracao` (inclui `apps/api/test/integracao/**/*.test.ts`, `testes/banco/**/*.test.ts`; `fileParallelism: false`; `testTimeout: 20000`).
- [ ] **Step 5: Teste que falha.** `packages/contratos/test/papeis.test.ts`:

```ts
import { expect, test } from 'vitest'
import { PAPEIS } from '../src/index.js'
test('papeis do sistema', () => { expect(PAPEIS).toEqual(['dono', 'gerente', 'recepcao', 'camareira']) })
```

- [ ] **Step 6:** `npm install` e depois `npm run test:unidade`. Expected: FAIL (módulo `../src/index.js` não existe).
  Se `npm install` falhar por conflito de peer entre majors novas (TypeScript 7, ESLint 10, Vitest 5): recuar **uma** major só no pacote conflitante, registrar no ledger `Ruling: <pacote> fixado em <versão> — conflito de peer com <outro>`, e seguir.
- [ ] **Step 7:** Implementar `packages/contratos/src/index.ts` com `PAPEIS` e `Papel`.
- [ ] **Step 8:** `npm run test:unidade` → PASS (1 teste). `npm run lint` → sem erros. `npm run typecheck` → sem erros.
- [ ] **Step 9: Commit** `chore: esqueleto do monorepo e ferramentas`.

### Task 2: Banco local, papéis e funções auxiliares

**Files:**
- Create: `supabase/config.toml` (via `npx supabase init`), `supabase/migrations/0001_base.sql`, `supabase/seed.sql`
- Create: `scripts/env-local.mjs`, `testes/apoio/banco.ts`, `testes/banco/base.test.ts`

**Interfaces:**
- Produces (SQL): `app.motel_atual()`, `app.usuario_atual()`, `app.proibir_alteracao()`, papel `app_servidor` e seus `grant usage` — exatamente como em `02-modelo-de-dados.md` §2. **Não** entram neste arquivo `app.moteis_do_usuario()` e `app.moteis_com_papel(text[])`: elas citam `public.membros` e nascem na Task 3 (ver o aviso no SQL da especificação).
- Produces (TS, `testes/apoio/banco.ts`):
  - `sqlAdmin: Sql` — conexão `postgres://postgres:postgres@127.0.0.1:54322/postgres`
  - `sqlServidor: Sql` — conexão `postgres://app_servidor:dev-local-apenas@127.0.0.1:54322/postgres`, `prepare: false`
  - `comoServidor<T>(motelId: string | null, usuarioId: string | null, fn: (tx: Sql) => Promise<T>): Promise<T>` — abre transação em `sqlServidor`; se os ids não forem nulos faz os dois `set_config(..., true)`.
- Produces: `scripts/env-local.mjs` roda `npx supabase status -o env` e grava `.env.local` com `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (do `app_servidor`), `DATABASE_URL_ADMIN`, `DOMINIO_APP=exemplo.test`.

- [ ] **Step 1:** `npx supabase init` (aceitar padrões). `npx supabase start`. Expected: imprime `API URL: http://127.0.0.1:54321` e `DB URL: ...54322...`.
- [ ] **Step 2: Teste que falha.** `testes/banco/base.test.ts`:

```ts
import { expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from '../apoio/banco.js'

test('papel app_servidor existe, com login e sem bypass de RLS', async () => {
  const [r] = await sqlAdmin`select rolcanlogin, rolbypassrls from pg_roles where rolname = 'app_servidor'`
  expect(r).toEqual({ rolcanlogin: true, rolbypassrls: false })
})
test('motel_atual e nulo sem set_config e devolve o uuid quando fixado', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  expect(await comoServidor(null, null, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBeNull()
  expect(await comoServidor(id, id, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBe(id)
})
test('set_config nao vaza para a transacao seguinte', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  await comoServidor(id, id, async (tx) => tx`select 1`)
  expect(await comoServidor(null, null, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBeNull()
})
```

- [ ] **Step 3:** `npm run test:integracao`. Expected: FAIL (`testes/apoio/banco.js` não existe).
- [ ] **Step 4:** Criar `testes/apoio/banco.ts` (interfaces acima; dependência `postgres` na raiz como devDependency). Rodar de novo. Expected: FAIL com `role "app_servidor" does not exist` ou senha recusada.
- [ ] **Step 5:** Escrever `supabase/migrations/0001_base.sql` copiando o SQL de `02-modelo-de-dados.md` §2 (menos as duas funções que citam `membros` e o `revoke`/`grant` delas), precedido de `create extension if not exists pgcrypto with schema extensions;`. Em `supabase/seed.sql`: `alter role app_servidor with password 'dev-local-apenas';`.
- [ ] **Step 6:** `npx supabase db reset` e `npm run test:integracao`. Expected: PASS (3 testes).
- [ ] **Step 7:** Criar `scripts/env-local.mjs`; rodar `node scripts/env-local.mjs`; conferir que `.env.local` existe e está no `.gitignore`. Preencher `.env.example` com os mesmos nomes e valores vazios.
- [ ] **Step 8: Commit** `feat: banco local, papel app_servidor e funcoes auxiliares`.

### Task 3: Tabelas de tenância e auditoria, com isolamento provado

**Files:**
- Create: `supabase/migrations/0002_tenancia_e_auditoria.sql`
- Create: `testes/apoio/fabrica.ts`, `testes/banco/isolamento.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces (SQL): `app.moteis_do_usuario()` e `app.moteis_com_papel(text[])` (SQL do §2), criadas logo depois de `create table membros` e antes da primeira política; tabelas `moteis`, `perfis`, `membros`, `dispositivos`, `eventos`, `comandos`, `acessos` exatamente como em `02-modelo-de-dados.md` §4, cada uma com o molde de RLS do §3 e as variações anotadas (`eventos`: leitura só dono/gerente + [acrescimo]; `comandos`, `acessos`: sem leitura para `authenticated` + [acrescimo]; `membros`: grant por coluna; `moteis`: políticas pela coluna `id`).
- Produces (TS, `testes/apoio/fabrica.ts`):
  - `criarMotel(nome?: string): Promise<{ id: string; slug: string }>` (via `sqlAdmin`)
  - `criarUsuario(motelId: string, papel: Papel): Promise<{ id: string; email: string; senha: string; cliente: SupabaseClient }>` — cria no Auth com `auth.admin.createUser({ email_confirm: true })` (chave de serviço), insere `perfis` e `membros` via `sqlAdmin`, e devolve um cliente supabase-js **já autenticado** com a chave anônima.
  - e-mails gerados: `` `${papel}.${crypto.randomUUID().slice(0, 8)}@exemplo.test` ``

- [ ] **Step 1: Teste que falha.** `testes/banco/isolamento.test.ts` — criar em `beforeAll` dois motéis A e B, com `donoA`, `recepcaoA`, `camareiraA`, `donoB`, e **uma linha em `eventos`, `comandos` e `acessos`** de cada motel, inserida com `sqlAdmin` (o trigger de somente-acréscimo é `for each row`: sem linha, o teste I7 não prova nada). Casos (cada um um `test`):

```ts
// I9 — leitura não cruza motéis
expect((await donoA.cliente.from('moteis').select('id')).data).toEqual([{ id: A.id }])
expect((await donoA.cliente.from('membros').select('motel_id')).data!.every((m) => m.motel_id === A.id)).toBe(true)
// I11 — navegador não escreve (cada tabela: moteis, perfis, membros, eventos, comandos)
const r = await donoA.cliente.from('moteis').update({ nome: 'x' }).eq('id', A.id).select()
expect(r.data ?? []).toEqual([]); expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).not.toBe('x')
expect((await donoA.cliente.from('membros').insert({ motel_id: A.id, usuario_id: donoA.id, papel: 'dono' })).error).not.toBeNull()
// I12 — pin_hash não sai
expect((await donoA.cliente.from('membros').select('pin_hash')).error).not.toBeNull()
// I10 — API sem motel fixado não lê nem escreve
expect(await comoServidor(null, null, (tx) => tx`select id from moteis`)).toHaveLength(0)
await expect(comoServidor(null, null, (tx) => tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em) values (${A.id}, 't', 'x', ${A.id}, ${donoA.id}, ${A.id}, now())`)).rejects.toThrow()
// API com motel A fixado não lê nem escreve em B
expect(await comoServidor(A.id, donoA.id, (tx) => tx`select id from membros where motel_id = ${B.id}`)).toHaveLength(0)
await expect(comoServidor(A.id, donoA.id, (tx) => tx`update moteis set nome = 'invadido' where id = ${B.id} returning id`)).resolves.toHaveLength(0)
// I7 — eventos são somente-acréscimo, até para o postgres via trigger
await expect(sqlAdmin`update eventos set tipo = 'x'`).rejects.toThrow(/somente-acrescimo/)
// eventos: recepção não lê, dono lê; anon não lê nada
```

- [ ] **Step 2:** `npm run test:integracao`. Expected: FAIL (`relation "moteis" does not exist` / `fabrica.js` não existe).
- [ ] **Step 3:** Escrever `testes/apoio/fabrica.ts` e `0002_tenancia_e_auditoria.sql`. Para o teste I7 passar com `sqlAdmin`, o trigger `app.proibir_alteracao` é `before update or delete ... for each row` em `eventos`, `comandos`, `acessos`. Repetir o caso I7 para `delete` e para as três tabelas.
- [ ] **Step 4:** `npx supabase db reset; npm run test:integracao`. Expected: PASS (todos). Se um caso de I11 passar "por acaso" antes de existir a tabela, o teste está errado: revisar.
- [ ] **Step 5: Commit** `feat: tenancia, auditoria e isolamento entre moteis`.

### Task 4: API — conexão com motel fixado (`comTenant`) e saúde

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/banco.ts`, `apps/api/src/app.ts`, `apps/api/src/servidor-local.ts`, `apps/api/src/ambiente.ts`
- Test: `apps/api/test/integracao/banco.test.ts`, `apps/api/test/unidade/saude.test.ts`
- Create: `scripts/testar-pooler.mjs`

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `ambiente.ts`: `lerAmbiente(): { DATABASE_URL: string; SUPABASE_URL: string; SUPABASE_ANON_KEY: string; SUPABASE_SERVICE_ROLE_KEY: string; DOMINIO_APP: string }` (Zod; lança se faltar).
  - `banco.ts`: `comTenant<T>(motelId: string, usuarioId: string, fn: (tx: Sql) => Promise<T>): Promise<T>`, `type Sql` e `registrarAcesso(a: { motelId?: string | null; usuarioId?: string | null; ip?: string; porta?: number; metodo: string; rota: string; status: number }): Promise<void>` — `insert into acessos` fora de transação de motel (`04-comandos-e-api.md` §2 passo 5); valor que não é uuid vira `null`; **nunca lança** (erro vai para `console.error`). Nada mais exportado.
  - `app.ts`: `criarApp(opcoes?: { relogio?: () => Date }): Hono` com `GET /api/saude` → 200 `{ ok: true }`. `relogio` (padrão `() => new Date()`) é a única fonte de "agora" da API; os testes injetam um relógio falso. A resposta de `/api/saude` é `{ ok: true, agora: relogio().toISOString() }`.
  - `servidor-local.ts`: sobe `criarApp()` na porta 8787 (`@hono/node-server`).

- [ ] **Step 1: Testes que falham.**
  - `saude.test.ts`: `const r = await criarApp({ relogio: () => new Date('2026-12-01T17:00:00.000Z') }).request('/api/saude'); expect(r.status).toBe(200); expect(await r.json()).toEqual({ ok: true, agora: '2026-12-01T17:00:00.000Z' })`.
  - `banco.test.ts`: (a) `comTenant(A.id, donoA.id, tx => tx\`select id from moteis\`)` devolve só A; (b) duas chamadas concorrentes `Promise.all` para A e B devolvem cada uma o seu motel (prova que o `set_config` é por transação); (c) exceção dentro de `fn` faz rollback (inserir um evento, lançar, conferir com `sqlAdmin` que não existe); (d) `registrarAcesso({ metodo: 'POST', rota: '/x', status: 401 })` grava linha com `motel_id` e `usuario_id` nulos; `registrarAcesso({ motelId: 'lixo', ... })` grava com `motel_id` nulo e não lança.
- [ ] **Step 2:** `npm test`. Expected: FAIL (módulos não existem).
- [ ] **Step 3:** Implementar. `banco.ts` cria `postgres(DATABASE_URL, { prepare: false, max: 1 })` no escopo do módulo; `comTenant` = `sql.begin(async (tx) => { await tx\`select set_config('app.motel_id', ${motelId}, true), set_config('app.usuario_id', ${usuarioId}, true)\`; return fn(tx) })`. Validar com Zod que os dois ids são uuid antes de abrir a transação.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Regra de lint.** Em `eslint.config.js`, `no-restricted-imports` proibindo `postgres` em `apps/**` exceto `apps/api/src/banco.ts`. Provar: criar temporariamente `apps/api/src/x.ts` com `import postgres from 'postgres'`, rodar `npm run lint` (Expected: erro), apagar o arquivo.
- [ ] **Step 6:** `scripts/testar-pooler.mjs`: recebe `DATABASE_URL` por variável de ambiente; abre duas transações em sequência; na primeira fixa `app.motel_id` e lê `app.motel_atual()` (espera o uuid); na segunda lê sem fixar (espera `null`); imprime `POOLER OK` ou sai com código 1. Rodar contra o banco local: Expected `POOLER OK`. (O teste contra o pooler real é na Task 8.)
- [ ] **Step 7: Commit** `feat: api com comTenant e rota de saude`.

### Task 5: Pipeline de comandos com o primeiro comando (`motel.configurar`)

**Files:**
- Create: `packages/contratos/src/envelope.ts`, `packages/contratos/src/erros.ts`, `packages/contratos/src/permissoes.ts`, `packages/contratos/src/comandos/motel.ts`, `packages/contratos/src/comandos/index.ts` (onde mora `ESQUEMAS_DADOS`)
- Create: `apps/api/src/executar-comando.ts`, `apps/api/src/autenticar.ts`, `apps/api/src/manipuladores/index.ts`, `apps/api/src/manipuladores/motel.ts`
- Modify: `apps/api/src/app.ts` (rota `POST /api/comandos`)
- Test: `packages/contratos/test/envelope.test.ts`, `apps/api/test/integracao/comandos-motel.test.ts`

**Interfaces:**
- Consumes: `comTenant` (Task 4), `fabrica` (Task 3).
- Produces (`@gestor/contratos`):
  - `EnvelopeComando` (Zod) e `type Envelope` conforme `04-comandos-e-api.md` §1.
  - `class ErroNegocio extends Error { constructor(readonly codigo: string, readonly detalhes?: unknown) }`
  - `PERMISSOES: Record<TipoComando, { direto: Papel[]; comAprovacao: Papel[] }>` — nesta fase só a chave `'motel.configurar': { direto: ['dono'], comAprovacao: [] }`; `type TipoComando = keyof typeof PERMISSOES`.
  - `resolverPermissao(tipo: TipoComando, papel: Papel, dados: unknown): 'direto' | 'aprovacao' | 'negado'` — nesta fase só a regra geral do §3.1 (as exceções entram na Fase 1A). O pipeline usa **esta função**, nunca `PERMISSOES` direto.
  - `class ErroPermissao extends Error { constructor(readonly codigo: 'SEM_PERMISSAO' | 'APROVACAO_NECESSARIA' | 'PIN_INVALIDO' | 'PIN_BLOQUEADO') }`
  - `ESQUEMAS_DADOS: Record<TipoComando, ZodType>` — `motel.configurar`: objeto estrito com todos os campos opcionais do §3, `fuso` validado por `Intl.supportedValuesOf('timeZone').includes`, `congelamentoMin` inteiro 0..120, e refinamento "pelo menos um campo".
- Produces (API):
  - `autenticar(token: string | undefined): Promise<string | null>` (id do usuário via `supabase.auth.getUser`).
  - `executarComando(envelopeBruto: unknown, token: string | undefined, meta: { ip?: string; porta?: number }): Promise<{ status: 200|400|401|403|409|500; corpo: object }>` — segue o pipeline do §2 passo a passo.
  - `type Manipulador<D> = (ctx: Contexto, dados: D) => Promise<object>`; `manipuladores: Record<TipoComando, Manipulador<any>>`.

- [ ] **Step 1: Teste de contrato que falha** (`envelope.test.ts`): envelope válido passa; `id` não-uuid falha; `tipo` desconhecido falha; `dados` de `motel.configurar` vazio `{}` falha; `fuso: 'Marte/Olimpo'` falha; `congelamentoMin: 1.5` falha.
- [ ] **Step 2:** `npm run test:unidade` → FAIL. Implementar contratos. → PASS. Commit `feat: contratos do envelope e de motel.configurar`.
- [ ] **Step 3: Teste de integração que falha** (`comandos-motel.test.ts`), usando `criarApp().request('/api/comandos', { method: 'POST', headers, body })` e tokens de `(await usuario.cliente.auth.getSession()).data.session!.access_token`:

| Caso | Entrada | Esperado |
|---|---|---|
| sucesso | dono A, `{ nome: 'Novo Nome' }` | 200; `moteis.nome` mudou; 1 linha em `eventos` com `tipo = 'motel.configurado'`, `ator_id` = dono, `payload` contendo anterior e novo; 1 linha em `comandos` |
| idempotência | repetir o **mesmo** envelope | 200 com corpo idêntico; continua 1 evento |
| papel insuficiente | recepção A | 403 `SEM_PERMISSAO`; nome não muda; 0 eventos novos |
| outro motel | dono A com `motelId` de B | 403 `SEM_PERMISSAO`; B intacto |
| sem token / token lixo | — | 401 `NAO_AUTENTICADO` |
| dados inválidos | `{ congelamentoMin: -1 }` | 400 `ENTRADA_INVALIDA` |
| registro de acesso | qualquer caso acima | linha em `acessos` com `rota = '/api/comandos'` e o `status` devolvido |

- [ ] **Step 4:** `npm run test:integracao` → FAIL (rota não existe / 404).
- [ ] **Step 5:** Implementar `autenticar`, `executarComando`, o manipulador `motel.configurar` (faz `select ... for update` do motel, `update` só dos campos enviados, `ctx.registrarEvento`), a chamada a `registrarAcesso` de `banco.ts` (aguardada antes de responder, em todo status) e a rota.
- [ ] **Step 6:** `npm test` → PASS (todos). `npm run lint`, `npm run typecheck` limpos.
- [ ] **Step 7: Commit** `feat: pipeline de comandos e motel.configurar`.

### Task 6: Web — shell PWA, login e sessão

**Files:**
- Create: `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/rotas.tsx`, `apps/web/src/estilos.css`
- Create: `apps/web/src/sessao/login.ts`, `apps/web/src/sessao/SessaoProvider.tsx`, `apps/web/src/sessao/ExigePapel.tsx`, `apps/web/src/sessao/dispositivo.ts`, `apps/web/src/sessao/supabase.ts`
- Create: `apps/web/src/telas/Entrar.tsx`, `apps/web/src/telas/Inicio.tsx`, `apps/web/src/comandos/enviar.ts`, `apps/web/src/comandos/mensagens.ts`
- Create: `scripts/semear.mjs`, `playwright.config.ts`, `e2e/login.spec.ts`
- Test: `apps/web/test/unidade/login.test.ts`, `apps/web/test/unidade/enviar.test.ts`

**Interfaces:**
- Produces:
  - `normalizarLogin(texto: string, slugMotel: string, dominio: string): string` — `trim` + minúsculas; se contém `@`, devolve como está; senão `` `${texto}.${slugMotel}@login.${dominio}` ``.
  - `useSessao(): { usuario: { id: string; nome: string } | null; motel: { id: string; nome: string; slug: string } | null; papel: Papel | null; moteis: Array<{ id: string; nome: string; papel: Papel }>; escolherMotel(id: string): void; sair(): Promise<void>; carregando: boolean }`
  - `<ExigePapel papeis={Papel[]}>` — sem sessão → `/entrar`; papel fora da lista → `/`.
  - `obterDispositivoId(): string` (uuid em `localStorage['dispositivoId']`).
  - `enviarComando<T = unknown>(tipo: TipoComando, dados: unknown, aprovacao?: { aprovadorId: string; pin: string }): Promise<T>`; `class ErroComando extends Error { codigo: string; detalhes?: unknown }`.
  - `scripts/semear.mjs`: cria (idempotente) o motel `demo` ("Motel Demonstração") e os usuários `dono.demo@exemplo.test`, `gerente.demo@exemplo.test`, `recepcao.demo@exemplo.test`, `camareira.demo@exemplo.test` (padrão `<papel>.<slug>@exemplo.test`, mantido na Fase 1C), senha `senha-de-teste-123`, no banco **local**. Recusa rodar se `SUPABASE_URL` não for `127.0.0.1`/`localhost`.
- Tela `/entrar`: campos "Código do motel", "Usuário ou e-mail", "Senha". Tela `/`: "Olá, {nome}" + nome do motel + papel + botão Sair. Proxy do Vite: `/api` → `http://127.0.0.1:8787`.

- [ ] **Step 1: Testes de unidade que falham.** `login.test.ts`: `normalizarLogin(' Maria ', 'demo', 'exemplo.test')` → `'maria.demo@login.exemplo.test'`; `normalizarLogin('Dono@Exemplo.test', 'demo', 'exemplo.test')` → `'dono@exemplo.test'`. `enviar.test.ts` (com `fetch` simulado): envia `Authorization: Bearer <token>`, corpo com `id` uuid, `motelId`, `dispositivoId`; resposta 409 `{ ok:false, erro:{ codigo:'X' } }` vira `ErroComando` com `codigo === 'X'`; duas chamadas geram `id` diferentes.
- [ ] **Step 2:** `npm run test:unidade` → FAIL. Scaffold do app (`npm create vite@latest apps/web -- --template react-ts`, depois ajustar ao workspace), Tailwind 4 pelo plugin do Vite, implementar as duas funções. → PASS.
- [ ] **Step 3:** Implementar sessão, guarda, telas e `vite-plugin-pwa` (`registerType: 'prompt'`, manifest conforme `05-telas-e-fluxos.md` §8; **sem** cache de `/api` nem do Supabase).
- [ ] **Step 4: E2E que falha → passa.** `e2e/login.spec.ts` (Playwright, sobe `npm run dev`): login com código `demo` + `recepcao.demo@exemplo.test` mostra "Motel Demonstração" e "recepcao"; senha errada mostra "Usuário ou senha incorretos"; acessar `/` sem sessão redireciona para `/entrar`. Rodar `node scripts/semear.mjs` antes. `npx playwright test` → PASS (3).
- [ ] **Step 5:** `npm run build -w apps/web` → gera `dist/` com `manifest.webmanifest` e `sw.js`.
- [ ] **Step 6: Commit** `feat: shell pwa, login e sessao`.

### Task 7: Integração contínua

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1:** Workflow em `push` e `pull_request`: `actions/checkout`, `actions/setup-node` (24, cache npm), `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unidade`; depois `npx supabase start`, `node scripts/env-local.mjs`, `npm run test:integracao`; depois `node scripts/semear.mjs`, `npx playwright install --with-deps chromium`, `npx playwright test`.
  O repositório é **público** (decisão do dono do projeto, 2026-12-04): o workflow de CI **não usa segredo nenhum** (só o banco local) e **nunca** usa o gatilho `pull_request_target`.
- [ ] **Step 2:** `git push` para o repositório remoto, que já existe. **[HUMANO]:** em Settings → Code security, ligar *Secret scanning* e *Push protection* (grátis em repositório público). Expected: workflow verde no GitHub (`gh run watch`).
- [ ] **Step 3: Commit** `ci: lint, tipos, testes e e2e`.

### Task 8: Ambiente remoto e deploy

**Files:**
- Create: `apps/api/src/servidor.ts`, `apps/api/test/unidade/servidor.test.ts`, `docs/operacao/backup/backup.yml`, `docs/operacao/deploy.md`
- Modify: `package.json` (scripts `build` e `start`)

**Interfaces:**
- Produces: `docs/operacao/deploy.md` com o passo a passo abaixo, para repetir em produção.

- [ ] **Step 1 [HUMANO]:** Criar projeto Supabase na região **South America (São Paulo)**; copiar *project ref*, URL, chave anônima e chave de serviço para um gerenciador de senhas (não para o chat).
- [ ] **Step 2:** Aplicar as migrations no projeto remoto. A forma de apontar o projeto mudou na CLI v3: rodar `npx supabase db push --help` e usar a forma atual (alvo `--remote`; se a ajuda ainda exigir `supabase link --project-ref <ref>` antes, fazer). Sempre com `--yes`. Expected: lista `0001_base.sql` e `0002_tenancia_e_auditoria.sql` aplicadas. Registrar o comando exato em `docs/operacao/deploy.md`.
- [ ] **Step 3 [HUMANO]:** No SQL Editor: `alter role app_servidor with password '<senha longa gerada>';`.
- [ ] **Step 4 — prova do pooler real.** Com `DATABASE_URL=postgres://app_servidor.<ref>:<senha>@<host-do-pooler>:6543/postgres?sslmode=require`: `node scripts/testar-pooler.mjs`. Expected: `POOLER OK`.
  Se falhar: **parar** com `BLOCKED` e o erro exato. É a hipótese que sustenta a decisão D6 do design; não contornar.
- [ ] **Step 5 — servidor de produção (um aplicativo Node só; design D14).** Teste primeiro (`servidor.test.ts`), com uma pasta temporária contendo `index.html` e `assets/a.js`: `criarServidor({ pastaWeb }).request('/mapa')` → 200 com o conteúdo do `index.html` e `Cache-Control: no-cache`; `/assets/a.js` → 200 com `Cache-Control` contendo `immutable`; `/api/saude` → JSON; `/api/nao-existe` → 404 JSON (**nunca** o `index.html`); `/sw.js` e `/manifest.webmanifest` → `no-cache`. Expected: FAIL (`criarServidor` não existe). Implementar `apps/api/src/servidor.ts`: `criarServidor(opcoes: { pastaWeb: string }): Hono` = `criarApp()` + `serveStatic` de `@hono/node-server` + fallback para `index.html` em toda rota que não começa com `/api/`; quando executado direto, escuta em `process.env.PORT` com `pastaWeb = apps/web/dist`. O IP de origem para `registrarAcesso` vem do primeiro valor de `x-forwarded-for` (a hospedagem fica atrás de proxy). Scripts raiz: `build` (web e depois api) e `start`. Expected: PASS. Conferir local: `npm run build; npm start` e abrir `http://localhost:<PORT>/entrar`.
- [ ] **Step 6 [HUMANO]:** Na Hostinger: confirmar que o plano contratado roda **aplicativo Node.js** (ou é VPS) e, havendo escolha, em datacenter no Brasil; apontar o domínio/subdomínio com HTTPS; autorizar o conector da Hostinger na sessão do executor. Cadastrar as variáveis de `04-comandos-e-api.md` §7 e as `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` (estas duas entram no **build** da SPA).
  O executor publica com a skill `hostinger:hosting-deploy-nodejs-app`. Se o plano não roda Node.js: parar com `NEEDS_CONTEXT` (alternativas no design, D14); **não** trocar de hospedagem por conta própria.
- [ ] **Step 7:** Após o deploy: `curl https://<dominio>/api/saude` → `{"ok":true,"agora":"..."}`. Criar o motel piloto e o dono com um script de plataforma (`scripts/criar-motel.mjs <slug> <nome> <email-do-dono>`, usando `DATABASE_URL_ADMIN` e a chave de serviço remotas, passadas por variável de ambiente). Login pelo navegador no domínio publicado.
- [ ] **Step 8 — backup diário (obrigatório enquanto o banco estiver no plano grátis; design §7).** O repositório do código é **público**, e artefato de repositório público é baixável por terceiros: por isso o backup roda num **repositório privado separado**, só para isso. **[HUMANO]:** criar esse repositório privado (sugestão de nome: `motel-backup`) e cadastrar nele os segredos `BACKUP_DATABASE_URL` (usuário `postgres`) e `BACKUP_PASSPHRASE`. O executor escreve o workflow em `docs/operacao/backup/backup.yml` (fonte, sem segredo nenhum) e o copia para `.github/workflows/backup.yml` do repositório privado. O workflow: agendado uma vez por dia e também manual (`workflow_dispatch`); instala o `pg_dump` da **mesma versão principal** do Postgres do projeto (`select version()`), faz dump dos schemas `public` e `app` pela conexão de sessão do pooler, cifra com `gpg --symmetric` e guarda como artefato com retenção de 30 dias. Se o repositório de backup não existir ou estiver público: parar com `NEEDS_CONTEXT`. **Nunca** colocar esse workflow no repositório do código.
  `// atalho: backup por dump diário em artefato; sair para o backup nativo do Supabase Pro quando o motel desligar o sistema antigo ou no segundo cliente`
  Prova: rodar o workflow à mão, baixar o artefato, decifrar e restaurar no banco **local** (`psql` no `127.0.0.1:54322`, depois de `npx supabase db reset`); conferir que o motel piloto aparece. Registrar o passo a passo da restauração em `docs/operacao/deploy.md`. Backup nunca restaurado não conta como backup.
- [ ] **Step 9: Commit** `chore: deploy, backup diario e guia de operacao`.
