# Mapa de invariantes (I1–I13)

Definição: `docs/especificacao/02-modelo-de-dados.md` §6. Cada linha aponta o teste que a prova.

| # | Invariante | Arquivo | Teste |
|---|---|---|---|
| I1 | Uma suíte tem no máximo uma estadia aberta | `testes/banco/operacao.test.ts` | `I1: segunda estadia aberta na mesma suite e rejeitada` |
| I2 | Um operador tem no máximo um turno aberto por motel | `testes/banco/operacao.test.ts` | `I2: segundo turno aberto do mesmo operador e rejeitado; de outro operador e aceito` |
| I3 | Um motel tem no máximo uma tabela publicada | `testes/banco/cadastros.test.ts` | `I3: so uma tabela publicada por motel` |
| I4 | Tabela publicada não muda | `testes/banco/cadastros.test.ts` | `I4: publicada e imutavel, exceto publicada -> arquivada; rascunho aceita alteracao` |
| I5 | Estadia encerrada tem total coerente | `testes/banco/operacao.test.ts` | `describe I5: estadia encerrada tem total coerente` |
| I6 | Troco só em dinheiro; pagamento nunca negativo | `testes/banco/operacao.test.ts` | `describe I6: troco so em dinheiro, pagamento nunca negativo` |
| I7 | Evento, pagamento, ajuste, movimento e comando não são alterados nem apagados | `testes/banco/operacao.test.ts`, `testes/banco/isolamento.test.ts` | `describe I7: somente-acrescimo`; `describe I7 — somente-acrescimo, ate para o postgres` |
| I8 | Referência entre tabelas nunca cruza motéis | `testes/banco/operacao.test.ts`, `testes/banco/cadastros.test.ts` | `describe I8: referencia nao cruza moteis`; `I8: suite de A nao aceita categoria de B` |
| I9 | Usuário de um motel não lê outro motel | `testes/banco/isolamento.test.ts` | `describe I9 — leitura nao cruza moteis` |
| I10 | API sem motel fixado não lê nem escreve | `testes/banco/isolamento.test.ts` | `describe I10 — API sem motel fixado nao le nem escreve` |
| I11 | Navegador não escreve | `testes/banco/isolamento.test.ts` | `describe I11 — navegador nao escreve` |
| I12 | `pin_hash` nunca chega ao navegador | `testes/banco/isolamento.test.ts` | `describe I12 — pin_hash nao sai do banco` |
| I13 | Camareira não lê pagamentos, turnos, ajustes nem movimentos | `testes/banco/operacao.test.ts` | `describe I13: leitura por papel` |

Visão de ponta a ponta: `apps/api/test/integracao/noite-completa.test.ts` (uma noite inteira de operação, com a consistência suíte x estadia conferida no fim).
