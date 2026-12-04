# Ledger de execução

Uma linha por decisão pequena tomada na execução: `AAAA-MM-DD | fase/tarefa | o que | por quê`.

2026-12-04 | fase 0/task 1 | Ruling: typescript fixado em 6.0.3 — conflito de peer com typescript-eslint 8.74.0 (`typescript >=4.8.4 <6.1.0`) | regra do Step 6: recuar uma major no pacote conflitante
2026-12-04 | fase 0/task 1 | `vitest.workspace.ts` virou `vitest.config.ts` com `test.projects` | Vitest 5 não lê mais arquivo de workspace; só a forma mudou, os dois projetos são os do plano
2026-12-04 | fase 0/task 1 | `@types/node` 24.19.4 acrescentado às devDependencies e `tsconfig.json` raiz com `references` | `tsc -b` precisa de um tsconfig raiz; tipos do Node serão usados pela API
2026-12-04 | fase 0/task 1 | Task 1 executada sem Docker instalado (Step 1 pedia BLOCKED) | decisão do dono do projeto de seguir; nada nesta tarefa usa Docker. A Task 2 continua bloqueada até o Docker Desktop estar instalado
2026-12-04 | fase 0/task 2 | `supabase init` gera `supabase/config.jsonc` (não `config.toml`) | CLI 3.5.0; só a forma mudou. Não ativei a "pilha experimental" que a CLI oferece: mudaria portas fixas do plano
2026-12-04 | fase 0/task 2 | `supabase status -o env` devolve `API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY`, `DB_URL`; `scripts/env-local.mjs` mapeia esses nomes para os do plano | nomes da CLI v3
2026-12-04 | fase 0/task 2 | `testes/` ainda fora do `tsc -b` (nenhum tsconfig o inclui); Vitest roda, mas não checa tipos ali | o plano não define tsconfig para `testes/`; revisar na Task 3 ou 4
2026-12-04 | fase 0/task 3 | `@supabase/supabase-js` 2.120.0 entrou como devDependency da raiz | `testes/apoio/fabrica.ts` cria usuários no Auth e clientes autenticados; versão da pesquisa
2026-12-04 | fase 0/task 3 | Teste de `acessos` espera `permission denied` na leitura pelo `app_servidor`, não lista vazia | a especificação não dá `select` ao `app_servidor` em `acessos`; recusa é o comportamento certo
2026-12-04 | fase 0/task 3 | Prova de mutação: afrouxar `moteis_leitura` e `membros_servidor` para `true` derrubou 3 testes; banco recriado depois | mostrar que os testes de isolamento pegam política frouxa
2026-12-04 | fase 0/task 4 | `@hono/node-server` fixado em 2.1.11 (a pesquisa não listava versão) | `servidor-local.ts` pede o pacote; peer `hono ^4` atende 4.13.23
2026-12-04 | fase 0/task 4 | Conexão de `banco.ts` criada no primeiro uso, não ao importar o módulo | evita ler variável de ambiente antes de ela ser carregada (testes e scripts); continua `max: 1, prepare: false`
2026-12-04 | fase 0/task 4 | `testes/tsconfig.json` novo: checagem de tipos de `testes/**` e `apps/*/test/**`; `apps/api` checa só `src` | resolve a pendência da Task 2; `rootDir` da API não aceita arquivos de `testes/`
2026-12-04 | fase 0/revisão task 3 | Revisão independente achou: `service_role` com todos os privilégios nas tabelas; `truncate` furando o somente-acréscimo; `anon`/`authenticated` com uso dos contadores de `eventos`/`acessos`; padrões do Supabase dando grant em todo objeto novo. Corrigido na 0002 e em `02-modelo-de-dados.md` §3, com 6 testes vistos falhando antes | aprovado pelo dono do projeto (mudança architectural). A chave de serviço continua só para o Auth (`membro.criar`, `criar-motel.mjs`)
2026-12-04 | fase 0/revisão task 3 | Não corrigidos, de propósito: `perfis` gravável pela API a partir de qualquer motel do usuário; id global vindo do cliente (`dispositivos`, `comandos`) revela existência em outro motel | dependem de a API errar; anotar para a revisão da Fase 1B
2026-12-04 | fase 0/task 5 | `executarComando` recebe o instante em `meta.agora` (capturado pela rota com o relógio da app) | o plano não dizia como o relógio chega ao pipeline; mantém um único "agora" por comando
2026-12-04 | fase 0/task 5 | Envelope com `aprovacao` é recusado com 403 `PIN_INVALIDO` até existir `verificarAprovacao` (Fase 1B, Task 7) | falha fechada: nunca aceitar aprovação não conferida
2026-12-04 | fase 0/task 5 | Teste extra: mesmo `id` enviado por outro usuário → 409 `ID_REUTILIZADO`; corpo que não é JSON → 400 | regras do §2 passo 3.2 e passo 1 que a tabela do plano não cobria
2026-12-04 | fase 0/task 5 | `@supabase/supabase-js` 2.120.0 entrou nas dependências da API; `no-unused-vars` aceita parâmetro com prefixo `_` | `autenticar` usa `auth.getUser`; `resolverPermissao` recebe `_dados` ainda sem uso até a Fase 1A
