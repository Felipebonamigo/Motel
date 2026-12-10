# Pendências da Fase 1C

Registro do que ficou de fora ao fechar a Fase 1C (telas). Extraído do ledger de execução.

## Primeira tarefa pós-1C (bounded)

- N1: `apps/web/src/comandos/enviar.ts` chama `fetch` sem timeout. Se a requisição pendurar, o painel modal da suíte não fecha (bloqueio de I2). Sugestão: `AbortSignal.timeout(~20 s)` tratado como `FALHA_DE_REDE` (seguro: retentativa reaproveita o id).
- N2: em `LancarConsumo.tsx`, o aviso de "pode já ter entrado" some depois de Remover; `FALHA_DE_REDE` não invalida as consultas.
- N3: `e2e/reenvio.spec.ts` não confere que a primeira gravação respondeu 200.
- N4: `useHaComandoEmCurso` conta qualquer comando do aparelho (escolha deliberada, só registro).
- Termo "Total da conta" entra no glossário (`docs/especificacao/01-glossario-e-estados.md`).
- `e2e/pwa.spec.ts:54` falhou uma vez por timeout do service worker sob carga (instável).

## Minors adiados (por tarefa)

- Task 1: minor (deferred): formatarDuracao sem guarda para negativos/fração; Backspace com valor negativo
- Task 2: minor (deferred): catálogo do demo fora de transação (falha no meio deixa demo preso até db reset); motéis e2e acumulam no banco local; @ts-expect-error no import .mjs
- Task 3: minor (deferred): troca rápida de motel A→B→A pode reaproveitar canal ainda saindo; MapaProvisorio sem faixa de conexão (T5/T12)
- Task 4: minor (deferred): :has() da regra de escrita casa from em qualquer descendente (falso positivo raro); tipo capturado uma vez em useState; link /meu-pin com <a href>
- Task 5: minor (deferred): E2E do seletor de motel não confere troca do conteúdo; sem unidade de StatusSuite/IndicadorConexao; ExigePapel com Carregando fixo; contraste testado com fundos fixos; menu celular não conferido em aparelho
- Task 6: minor (deferred → T7): select de categoria não inclui a categoria inativa atual da suíte; "Nova suíte" habilitado sem categoria ativa. Minor (deferred): aviso genérico "Confira este campo"; aria-describedby; aviso não some ao corrigir; Esc durante envio; cast `as Aberto`.
- Task 7: minor (deferred): CampoDinheiro estilizado por seletor do wrapper, sem aria-invalid; Number() redundante no campo dinheiro; tipo do motivo editável após criado (conferir 04 §5); E2E só Desconto; produtos sem ordem no grupo
- Task 8: minor (deferred): PIN/senha não limpos em erro (escolha: permitir nova tentativa); falhaDeRede guarda JSON dos dados (com PIN) em memória até a próxima tentativa; fuso desconhecido do Intl sem aviso de campo; sem E2E de ULTIMO_DONO; troca de papel fora do escopo
- Task 10: minor (deferred): Cancelar do diálogo de publicar não limpa erro; simulador abre com entrada = saída (Período inválido); Editor.tsx com ruído de prettier. Rascunho fora do esquema: servidor revalida em publicarTabela (validarTabela + categorias ativas) — conferido pelo controlador.
- Task 13: minor (deferred): borda de janela (servidor responde LINHA_INDISPONIVEL, tela mostra); podeAbrir usa permissão de suite.bloquear (usar estadia.abrir — onda final); select de chegada não limpa erro; sem unidade de categoria sem linhas. PENDENTE DONO: observação do bloqueio não exibida (suites não guarda; precisa migration — architectural).
- Task 14: minor (deferred → onda final): carrinho editável durante o lote; quantidade mudada após FALHA_DE_REDE com consumo já gravado → ID_REUTILIZADO (409) preso até remover (gerar id novo ao mudar quantidade); quantidade 0 remove na hora; sem teste da retentativa com mesmos ids
- Task 16: minor (deferred): E2E gerente só desconto/cancelar; E2E (c)→(d) encadeado; DESCONTO_EXCESSIVO genérica. Percentual não existe na spec (só valor) — sem lacuna.
- Task 17: minor (deferred): E2E checa R$ só com diálogo fechado; cartão sem estadia em corrida. PENDENTE DONO: camareira recebe preços pela rede (RLS por tenant; blindar exige view/RLS — architectural).
- Task 19: minor (deferred → onda final): turnos limit 50 sem aviso; resumo do dia sem Ajustes (hospedagem+consumo ≠ faturamento); giro histórico com suítes ativas hoje (comentar); rótulo do filtro estadia.ajustada; limitesDoDia aceita data impossível; índice de eventos por registrado_em (migration futura)
- Task 20: minor (deferred): nome do usuário vazio offline; motelAtual não limpo na troca de usuário; preview 5174 pode servir dist velho local
- Task 20: minor (deferred → onda final): storageKey explícito no createClient; Casca: try/finally em sair(); E2E de cooldown 1,7 min sem sinal (page.clock ou @lento); usarUltimaLeitura mostra motéis de A para B se trocar usuário sem sair

## Decisões do dono (architectural)

- Ajustes sem tempo real em outros aparelhos (exige trigger/migration).
- Observação do bloqueio de suíte não é guardada (exige migration).
- Camareira recebe preços pela rede (blindar exige view/RLS).
- Índice de eventos por `ocorrido_em`.
- Persistir dados lidos para recarregar sem internet (gravaria estadias/valores no aparelho).
- Tempo máximo/inatividade de sessão no Supabase (sair sem internet não revoga o token no servidor).
- Comando "corrigir saída" (hoje: desconto com motivo e PIN).
- Deploy, noite completa à mão no ambiente publicado e criação do motel piloto (T21, passo 3).
