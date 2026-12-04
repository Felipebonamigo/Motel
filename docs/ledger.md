# Ledger de execução

Uma linha por decisão pequena tomada na execução: `AAAA-MM-DD | fase/tarefa | o que | por quê`.

2026-12-04 | fase 0/task 1 | Ruling: typescript fixado em 6.0.3 — conflito de peer com typescript-eslint 8.74.0 (`typescript >=4.8.4 <6.1.0`) | regra do Step 6: recuar uma major no pacote conflitante
2026-12-04 | fase 0/task 1 | `vitest.workspace.ts` virou `vitest.config.ts` com `test.projects` | Vitest 5 não lê mais arquivo de workspace; só a forma mudou, os dois projetos são os do plano
2026-12-04 | fase 0/task 1 | `@types/node` 24.19.4 acrescentado às devDependencies e `tsconfig.json` raiz com `references` | `tsc -b` precisa de um tsconfig raiz; tipos do Node serão usados pela API
2026-12-04 | fase 0/task 1 | Task 1 executada sem Docker instalado (Step 1 pedia BLOCKED) | decisão do dono do projeto de seguir; nada nesta tarefa usa Docker. A Task 2 continua bloqueada até o Docker Desktop estar instalado
