# 04 — Comandos e API

> Regra única de escrita: **o navegador lê direto do banco (RLS) e escreve só por comando na API.**
> O recepcionista faz parte do modelo de ameaça: nenhum valor em dinheiro vindo do cliente é confiado.
> A API recalcula tudo.

## 1. Transporte

```
POST /api/comandos
Authorization: Bearer <access_token do Supabase Auth>
Content-Type: application/json
```

Envelope (schema Zod `EnvelopeComando` em `packages/contratos`):

```ts
{
  id: string            // uuid v4 gerado no cliente = chave de idempotência
  tipo: TipoComando     // ex.: 'estadia.abrir'
  motelId: string       // uuid
  dispositivoId: string // uuid persistido no navegador
  ocorridoEm?: string   // ISO UTC; ignorado no MVP (servidor usa o próprio relógio); existe para a fila offline
  dados: unknown        // validado pelo schema do tipo
  aprovacao?: { aprovadorId: string; pin: string }   // ver seção 4
}
```

Respostas:

| HTTP | Corpo | Quando |
|---|---|---|
| 200 | `{ ok: true, resultado }` | executou (ou repetição idempotente: devolve o resultado gravado) |
| 400 | `{ ok: false, erro: { codigo: 'ENTRADA_INVALIDA', detalhes } }` | envelope ou `dados` fora do schema |
| 401 | `{ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } }` | token ausente/inválido |
| 403 | `{ ok: false, erro: { codigo: 'SEM_PERMISSAO' \| 'APROVACAO_NECESSARIA' \| 'PIN_INVALIDO' \| 'PIN_BLOQUEADO' } }` | papel não permite; falta ou falha de aprovação |
| 409 | `{ ok: false, erro: { codigo } }` | regra de negócio (códigos na seção 5) |
| 429 | `{ ok: false, erro: { codigo: 'MUITAS_TENTATIVAS' } }` | o IP acumulou 30 respostas 400/401 em 10 minutos; responde sem chamar o Auth e sem gravar em `acessos`. Comando autenticado e válido não conta |
| 500 | `{ ok: false, erro: { codigo: 'ERRO_INTERNO', id } }` | inesperado; `id` aparece no log do servidor, nunca o stack |

Outras rotas: `GET /api/saude` → `{ ok: true, agora: "<ISO UTC do relógio do servidor>" }` (sem banco). O navegador usa `agora` para calcular a diferença entre o relógio dele e o do servidor (ver `05-telas-e-fluxos.md` §2, Relógio); sem isso, um computador de recepção com a hora errada mostraria uma prévia diferente do valor oficial. Não há rotas de leitura de negócio no MVP.

## 2. Pipeline de execução (um único caminho, `apps/api/src/executar-comando.ts`)

1. Validar o envelope (Zod) **e** `dados` com o schema do tipo (`ESQUEMAS_DADOS[tipo]`). Falhou → 400. É validação pura, sem banco, por isso vem antes de tudo.
2. Autenticar: `usuarioId` a partir do token (`supabase.auth.getUser(token)` com a chave anônima). Falhou → 401.
   `// atalho: uma ida ao Auth por comando; trocar por verificação local via JWKS acima de ~20 comandos/s`
3. `comTenant(motelId, usuarioId, async (tx) => { ... })` — abre **uma** transação, fixa `app.motel_id` e `app.usuario_id` (ver `02-modelo-de-dados.md` §1.1). Dentro dela:
   1. **Papel:** `select papel from membros where usuario_id = $usuarioId and ativo`. Sem linha → 403 `SEM_PERMISSAO`. Vem antes da idempotência: quem não é membro ativo não recebe nem resultado antigo.
   2. **Idempotência:** `select tipo, ator_id, resultado from comandos where id = $id`. Achou com o **mesmo** `ator_id` e o **mesmo** `tipo` → devolve esse resultado e encerra (200). Achou com ator ou tipo diferente → 409 `ID_REUTILIZADO`.
   3. **Permissão:** `resolverPermissao(tipo, papel, dados)` (seção 3.1). `negado` → 403 `SEM_PERMISSAO`. `aprovacao` → verificar aprovação (seção 4). Se o envelope traz `aprovacao`, ela é **sempre** verificada (seção 4, a partir do passo 2), mesmo quando a decisão é `direto`.
   4. Executar o manipulador `manipuladores[tipo](ctx, dados)`. Ele lê com `select ... for update` o que vai alterar, aplica as regras, grava, e chama `ctx.registrarEvento(...)` pelo menos uma vez.
   5. `insert into comandos (id, motel_id, tipo, ator_id, resultado)`.
4. `commit`. Qualquer exceção → `rollback` completo (nenhum efeito parcial).
5. Antes de devolver a resposta (qualquer status, inclusive 400 e 401): `registrarAcesso({ motelId, usuarioId, ip, porta, metodo, rota, status })`, segunda e última função exportada por `apps/api/src/banco.ts`. Ela faz um `insert into acessos` **fora** de `comTenant` (sem motel fixado; a política de `acessos` aceita), com `motelId`/`usuarioId` nulos quando não são conhecidos ou não são uuid. O pipeline **aguarda** o insert (em função serverless, trabalho depois da resposta pode ser cortado), mas dentro de `try/catch`: falha ao registrar acesso vai para o log e nunca muda a resposta.

`ctx` entregue aos manipuladores:

```ts
interface Contexto {
  tx: Sql                       // transação postgres.js já com o motel fixado
  motelId: string; usuarioId: string; papel: Papel
  aprovadorId: string | null; dispositivoId: string; comandoId: string
  agora: Date                   // new Date() capturado UMA vez, no início do comando
  registrarEvento(e: { tipo: TipoEvento; entidadeTipo: string; entidadeId: string; suiteId?: string; payload?: object }): Promise<void>
  exigirAprovacao(): void       // lança ErroPermissao('APROVACAO_NECESSARIA') se papel é recepcao/camareira e aprovadorId é null
}
```

Nenhum manipulador usa `now()` do banco nem `new Date()`: todo instante gravado vem de `ctx.agora`. O relógio é injetável (`criarApp({ relogio })`) para os testes controlarem o tempo.

Erros de negócio são lançados como `new ErroNegocio(codigo)`; o pipeline converte em 409. Erros de permissão descobertos dentro do manipulador são `new ErroPermissao(codigo)`; o pipeline converte em 403. Violação de índice único conhecida vira o código correspondente (ex.: `estadias_uma_aberta_por_suite` → `SUITE_OCUPADA`).

## 3. Catálogo de comandos e permissões

`direto` = executa sem aprovação. `comAprovacao` = só com `aprovacao` válida de gerente ou dono.

| Tipo | `dados` | direto | comAprovacao | Evento |
|---|---|---|---|---|
| `motel.configurar` | `{ nome?, fuso?, modoCobranca?, congelamentoMin?, exigirMaioridade?, fechamentoCego? }` | dono | — | `motel.configurado` |
| `membro.criar` | `{ nome, login, senhaInicial, papel }` | dono, gerente¹ | — | `membro.criado` |
| `membro.alterar` | `{ membroId, papel?, ativo? }` | dono, gerente¹ | — | `membro.alterado` |
| `membro.definir_pin` | `{ pin }` (4–8 dígitos; define o PIN **do próprio usuário**) | dono, gerente | — | `membro.pin_definido` |
| `categoria.salvar` | `{ id?, nome, ordem, ativa }` | dono, gerente | — | `categoria.salva` |
| `suite.salvar` | `{ id?, nome, categoriaId, ordem, ativa }` | dono, gerente | — | `suite.salva` |
| `produto.salvar` | `{ id?, nome, grupo, precoCentavos, tipoFiscal, ativo }` | dono, gerente | — | `produto.salvo` |
| `motivo.salvar` | `{ id?, tipo, descricao, ativo }` | dono, gerente | — | `motivo.salvo` |
| `tabela.salvar_rascunho` | `{ id?, conteudo }` | dono, gerente | — | `tabela.rascunho_salvo` |
| `tabela.publicar` | `{ id }` | dono | — | `tabela.publicada` |
| `turno.abrir` | `{ fundoTrocoCentavos }` | dono, gerente, recepcao | — | `turno.aberto` |
| `turno.fechar` | `{ declarado: { dinheiro, pix, debito, credito } }` (centavos) | dono, gerente, recepcao | — | `turno.fechado` |
| `caixa.movimentar` | `{ id, tipo, valorCentavos, motivoId?, observacao? }` | dono, gerente; recepcao só `suprimento` | recepcao (`sangria`, `despesa`) | `caixa.movimentado` |
| `estadia.abrir` | `{ id, suiteId, linhaId?, pessoas, tipoChegada, maioridadeConferida }` | dono, gerente, recepcao | — | `estadia.aberta` |
| `estadia.lancar_consumo` | `{ id, estadiaId, produtoId, quantidade }` | dono, gerente, recepcao, camareira | — | `estadia.consumo_lancado` |
| `estadia.estornar_consumo` | `{ consumoId, motivoId }` | dono, gerente | recepcao | `estadia.consumo_estornado` |
| `estadia.alterar_pessoas` | `{ estadiaId, pessoas }` | dono, gerente, recepcao | — | `estadia.pessoas_alteradas` |
| `estadia.solicitar_conta` | `{ estadiaId }` | dono, gerente, recepcao | — | `estadia.conta_solicitada` |
| `estadia.prorrogar` | `{ estadiaId }` | dono, gerente, recepcao | — | `estadia.prorrogada` |
| `estadia.ajustar` | `{ id, estadiaId, tipo, valorCentavos, motivoId, observacao? }` | dono, gerente | recepcao | `estadia.ajustada` |
| `estadia.trocar_suite` | `{ estadiaId, novaSuiteId, manterTarifa, motivoId }` | dono, gerente; recepcao se mesma categoria | recepcao (outra categoria) | `estadia.suite_trocada` |
| `estadia.corrigir_entrada` | `{ estadiaId, novaEntradaEm, motivoId }` | dono, gerente | recepcao | `estadia.entrada_corrigida` |
| `estadia.encerrar` | `{ estadiaId, totalEsperadoCentavos, pagamentos: [{ id, forma, valorCentavos, recebidoCentavos }] }` | dono, gerente, recepcao | — | `estadia.encerrada` |
| `estadia.cancelar` | `{ estadiaId, motivoId }` | dono, gerente | recepcao | `estadia.cancelada` |
| `suite.iniciar_limpeza` | `{ id, suiteId }` | todos | — | `suite.limpeza_iniciada` |
| `suite.concluir_limpeza` | `{ suiteId }` | todos | — | `suite.limpeza_concluida` |
| `suite.bloquear` | `{ suiteId, observacao }` | dono, gerente, recepcao | — | `suite.bloqueada` |
| `suite.liberar` | `{ suiteId }` | dono, gerente, recepcao | — | `suite.liberada` |

¹ Gerente não cria nem altera `dono` ou `gerente` (→ `SEM_PERMISSAO`).

`PERMISSOES` é um objeto de dados em `packages/contratos/src/permissoes.ts`, exportado e usado **também** pelo navegador para esconder botões. Esconder botão é conveniência; a regra que vale é a do servidor.

### 3.1 Permissões condicionais

`resolverPermissao(tipo, papel, dados): 'direto' | 'aprovacao' | 'negado'` é função pura em `packages/contratos`. Regra geral: papel em `PERMISSOES[tipo].direto` → `direto`; senão, em `comAprovacao` → `aprovacao`; senão `negado`. Exceções, todas decididas só com `dados`:

| Tipo | Papel | Condição | Decisão |
|---|---|---|---|
| `caixa.movimentar` | recepcao | `dados.tipo === 'suprimento'` | `direto` |
| `caixa.movimentar` | recepcao | `sangria` ou `despesa` | `aprovacao` |
| `membro.criar` | gerente | `dados.papel` é `dono` ou `gerente` | `negado` |
| `estadia.trocar_suite` | recepcao | sempre | `direto` (a condição depende do banco; ver abaixo) |

Duas condições dependem do banco e são conferidas **dentro do manipulador**:

- `estadia.trocar_suite`: se a categoria da nova suíte difere da atual, o manipulador chama `ctx.exigirAprovacao()`.
- `membro.alterar`: se o ator é gerente e o membro-alvo é `dono` ou `gerente`, ou `dados.papel` é `dono`/`gerente`, o manipulador lança `ErroPermissao('SEM_PERMISSAO')`.

Em `PERMISSOES`, `caixa.movimentar` fica `{ direto: ['dono','gerente'], comAprovacao: ['recepcao'] }` e `estadia.trocar_suite` fica `{ direto: ['dono','gerente','recepcao'], comAprovacao: [] }`; as exceções vivem em `resolverPermissao` e nos manipuladores.

## 4. Aprovação por PIN

Quando o papel do ator está em `comAprovacao`:

1. Sem `aprovacao` no envelope → 403 `APROVACAO_NECESSARIA`.
2. Buscar o membro `aprovadorId` no motel atual `for update`. Precisa ser ativo, `dono` ou `gerente`, com `pin_hash` definido. Senão → 403 `PIN_INVALIDO`.
3. `pin_bloqueado_ate > agora` → 403 `PIN_BLOQUEADO`.
4. Conferir **no banco**: `select pin_hash = extensions.crypt($pin, pin_hash)` (sempre com o schema `extensions` escrito: o papel `app_servidor` não tem esse schema no `search_path`). O hash nunca sai do Postgres.
5. Errou: `pin_tentativas += 1`; ao chegar a 5, `pin_bloqueado_ate = agora + 15 min` e `pin_tentativas = 0`; registrar evento `aprovacao.pin_incorreto`; → 403 `PIN_INVALIDO`.
6. Acertou: `pin_tentativas = 0`; `ctx.aprovadorId = aprovadorId`; todo evento do comando sai com `aprovador_id`.

O evento `aprovacao.pin_incorreto` sai com `entidade_tipo = 'membro'`, `entidade_id` = `id` do membro aprovador, `ator_id` = quem enviou o comando, `comando_id` = `id` do envelope. Quando o aprovador informado não existe no motel (passo 2), não há entidade: responde `PIN_INVALIDO` sem evento.

**Onde roda:** os passos 2 a 6 são a função `verificarAprovacao(motelId, usuarioId, aprovacao, agora, comandoId)` em `apps/api/src/aprovacao.ts`. Ela roda numa transação `comTenant` **própria, que termina antes** de a transação do comando abrir (a conexão é única, `max: 1`; transação dentro de transação travaria). Assim a contagem de tentativas fica gravada mesmo quando o comando é recusado. Antes de olhar o PIN, a função confere que `usuarioId` é membro ativo do motel; quem não é membro recebe `SEM_PERMISSAO` e **não** consome tentativa de ninguém. O pipeline chama `verificarAprovacao` sempre que o envelope traz `aprovacao`, logo depois de autenticar.

`membro.definir_pin` grava `extensions.crypt($pin, extensions.gen_salt('bf', 10))` (extensão `pgcrypto`). O PIN nunca é logado nem vai para `eventos.payload` ou `comandos.resultado`.

## 5. Regras por comando (o que não cabe na tabela)

Códigos de erro 409 entre parênteses.

**Regras gerais** — valem para todo comando:

- Entidade referenciada por id que não existe no motel atual (`NAO_ENCONTRADO`). Como a RLS esconde os outros motéis, id de outro motel cai aqui.
- Motivo informado precisa existir, estar ativo e ser do tipo que o comando pede (`MOTIVO_INVALIDO`).
- Comandos `*.salvar`: sem `id` cria; com `id` altera (`NAO_ENCONTRADO` se não existe). Nome repetido no motel (`NOME_DUPLICADO`).
- `suite.salvar` com `ativa = false` numa suíte com estadia aberta (`SUITE_OCUPADA`).
- `membro.criar` com login já usado (`LOGIN_DUPLICADO`). `membro.alterar` que deixaria o motel sem nenhum `dono` ativo (`ULTIMO_DONO`).
- `tabela.salvar_rascunho` com `id` de tabela que não é rascunho (`TABELA_NAO_EDITAVEL`). `tabela.publicar` idem.
- `estadia.estornar_consumo` em consumo já estornado (`CONSUMO_JA_ESTORNADO`).
- Todo comando `estadia.*` diferente de `abrir` exige estadia `aberta` (`ESTADIA_NAO_ABERTA`).
- `id` de envelope já usado por outro ator ou por outro tipo de comando (`ID_REUTILIZADO`; ver §2).
- `id` de entidade gerado pelo cliente (estadia, consumo, pagamento, ajuste, movimento, limpeza, cadastro) que já existe, no mesmo motel por outro comando ou em outro motel (`ID_REUTILIZADO`; a resposta não diz em qual motel).

**`tabela.publicar`** — roda `validarTabela` do motor com `fuso`/`congelamentoMin` do motel; qualquer problema de severidade `erro` (`TABELA_INVALIDA`, com a lista em `detalhes`). Toda `categoriaId` do conteúdo existe e está ativa (`TABELA_INVALIDA`). Arquiva a publicada atual e publica esta, na mesma transação. `versao` = maior versão do motel + 1, atribuída em `salvar_rascunho`.

**`turno.abrir`** — o operador não pode ter turno aberto (`TURNO_JA_ABERTO`).

**`turno.fechar`** — precisa existir turno aberto do ator (`SEM_TURNO_ABERTO`). Estadias abertas **não** impedem o fechamento: elas atravessam turnos e a receita entra no turno em que o pagamento acontece. `esperado` por forma = soma de `pagamentos.valor_centavos` do turno; em `dinheiro` soma ainda `fundo_troco + suprimentos − sangrias − despesas`. `diferenca_centavos` = soma de `declarado` − soma de `esperado`. Resultado: `{ turnoId, esperado: { dinheiro, pix, debito, credito }, diferencaCentavos }` (com `fechamento_cego`, é a primeira vez que o operador os vê).

**`caixa.movimentar`** — exige turno aberto do ator (`SEM_TURNO_ABERTO`). `sangria`/`despesa` não podem exceder o dinheiro esperado no momento (`SALDO_INSUFICIENTE`). `sangria` e `despesa` exigem `motivoId` do tipo correspondente (`MOTIVO_INVALIDO`).

**`estadia.abrir`** — exige turno aberto do ator (`SEM_TURNO_ABERTO`); suíte ativa e `livre` (`SUITE_INDISPONIVEL`); existe tabela publicada (`SEM_TABELA_PUBLICADA`); se `moteis.exigir_maioridade`, `maioridadeConferida` precisa ser `true` (`MAIORIDADE_NAO_CONFERIDA`). `linhaId` presente só se `modo_cobranca` ∈ {contratado, ambos}; ausente só se ∈ {automatico, ambos} (`MODO_COBRANCA_INVALIDO`). Chama `calcularConta` com `agora = entrada` para validar a linha; `ErroTarifa` vira 409 com o mesmo código. Grava `entrada_em = ctx.agora`, `categoria_id` = categoria da suíte, `tabela_preco_id` = publicada. Suíte → `ocupada`.

**`estadia.lancar_consumo`** — estadia `aberta` (`ESTADIA_NAO_ABERTA`); produto ativo (`PRODUTO_INATIVO`). Copia do produto: `produtos.nome` → `consumos.descricao` e `produtos.preco_centavos` → `consumos.preco_unit_centavos`. Camareira grava `origem = 'camareira'`. Continua permitido depois de "conta solicitada": é exatamente a conferência do frigobar antes do pagamento.

**`estadia.solicitar_conta`** — estadia aberta sem conta solicitada (`CONTA_JA_SOLICITADA`). Grava `conta_solicitada_em = ctx.agora`. Suíte → `conta_solicitada`.

**`estadia.prorrogar`** — desfaz: `conta_solicitada_em = null`; suíte → `ocupada`. Exige conta solicitada (`CONTA_NAO_SOLICITADA`).

**`estadia.ajustar`** — estadia aberta. `desconto` não pode deixar o total parcial (hospedagem agora + consumo + ajustes) negativo (`DESCONTO_EXCESSIVO`). Motivo do tipo igual ao do ajuste.

**`estadia.trocar_suite`** — nova suíte `livre` e ativa. Suíte antiga → `suja`; nova → status que a antiga tinha. Se categorias diferem e `manterTarifa = false`: `categoria_id` passa a ser a da nova suíte e `linha_id` vira `null` (recalcula a estadia inteira no modo automático; se o motel é só `contratado` → `TROCA_EXIGE_MANTER_TARIFA`). `entrada_em` não muda.

**`estadia.corrigir_entrada`** — `novaEntradaEm` não pode ser futura nem mais de 24 h antes da entrada atual (`HORARIO_INVALIDO`). Antes de gravar, revalida a linha no horário novo: chama `calcularConta` com `entrada = agora = novaEntradaEm` e a `linhaId`/`categoriaId` da estadia; `ErroTarifa` vira 409 com o mesmo código (ex.: pernoite contratado corrigido para um horário fora da janela → `LINHA_INDISPONIVEL`) e nada muda. Payload do evento guarda anterior e novo.

**`estadia.encerrar`** — o comando central:
1. `select ... for update` da estadia (aberta) e da suíte.
2. Exige turno aberto do ator.
3. `calculo = calcularConta({ tabela (conteúdo de tabela_preco_id + fuso + congelamento do motel), categoriaId, linhaId, entrada, agora: ctx.agora, contaSolicitadaEm, pessoas })`.
4. `total_hospedagem = calculo.totalCentavos`; `total_consumo` = soma de `consumos.total_centavos` não estornados; `total_ajustes` = acréscimos − descontos; `total = soma`; se `total < 0` → `total = 0` e `total_ajustes` é reduzido na mesma medida.
5. `totalEsperadoCentavos` (o que a tela mostrou) precisa ser **igual** ao `total` (`TOTAL_DIVERGENTE`, devolvendo o valor novo em `detalhes`). A tela mostra o valor novo e o operador confirma de novo. Isso cobre o minuto que virou entre a prévia e o clique.
6. Soma de `pagamentos[].valorCentavos` = `total` (`PAGAMENTO_DIVERGENTE`). `recebidoCentavos >= valorCentavos`; diferença (troco) só em `dinheiro`. `total = 0` aceita lista vazia.
7. Grava pagamentos (no turno do ator), fecha a estadia (`saida_em = ctx.agora`, `calculo`, totais, `encerrada_por`), suíte → `suja`.
8. Resultado: `{ estadiaId, totalCentavos, calculo, trocoCentavos }`.

**`estadia.cancelar`** — estadia aberta. Suíte → `suja`. Consumos não estornados impedem (`CANCELAMENTO_COM_CONSUMO`): estornar antes ou encerrar normalmente.

**`suite.iniciar_limpeza`** — suíte `suja` (`SUITE_NAO_SUJA`) → `em_limpeza`. `estadia_id` da limpeza = última estadia encerrada/cancelada daquela suíte **sem** limpeza associada; se não houver, `null`.

**`suite.concluir_limpeza`** — suíte `em_limpeza` → `livre`; fecha a limpeza aberta.

**`suite.bloquear`** — de `livre` ou `suja` → `manutencao` (`SUITE_INDISPONIVEL` caso contrário). **`suite.liberar`** — de `manutencao` → `suja` (passa por limpeza antes de vender).

Toda mudança de `suites.status` atualiza `status_desde = ctx.agora` e passa pela função única `mudarStatusSuite(ctx, suiteId, de: Status[], para: Status)`, que lança `SUITE_INDISPONIVEL` se o status atual não está em `de`.

## 6. `membro.criar` (único comando que fala com o Auth)

Login de funcionário não exige e-mail real: `login` (regex `^[a-z0-9._-]{3,30}$`) vira o e-mail sintético `<login>.<slug-do-motel>@login.<DOMINIO_APP>`. A tela de login acrescenta o sufixo quando o texto digitado não contém `@`. Dono e gerente podem ser criados com e-mail real (campo `login` contendo `@`).

Ordem: (1) dentro da transação, validar permissão; (2) `auth.admin.createUser({ email, password, email_confirm: true })` com a chave de serviço — a API não lê `auth.users`, então a unicidade é a do próprio Auth: erro de e-mail já cadastrado vira 409 `LOGIN_DUPLICADO`, antes de qualquer insert; (3) inserir `membros` e **depois** `perfis` (a política de `perfis` para a API exige que já exista membro daquele usuário no motel atual). Se (3) falhar, apagar o usuário criado em (2) (`auth.admin.deleteUser`) e relançar. A chave de serviço existe **só** em `apps/api/src/auth-admin.ts`.

## 7. Variáveis de ambiente da API

| Nome | Uso |
|---|---|
| `DATABASE_URL` | `postgres://app_servidor.<ref>:<senha>@<pooler>:6543/postgres` (local: `postgres://app_servidor:dev-local-apenas@127.0.0.1:54322/postgres`) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | validar token do usuário |
| `SUPABASE_SERVICE_ROLE_KEY` | só `membro.criar` |
| `DOMINIO_APP` | sufixo do e-mail sintético |

Cliente postgres.js: `postgres(DATABASE_URL, { prepare: false, max: 1, ssl: 'require' em produção })`, criado uma vez no escopo do módulo.
