# 05 — Telas e fluxos (MVP)

> SPA React (Vite) instalável como PWA. Um código, três usos: recepção (desktop/tablet, paisagem),
> camareira (celular) e dono/gerente (celular e desktop).
> Leitura: supabase-js + TanStack Query, sob RLS. Escrita: `enviarComando()` → `POST /api/comandos`.

## 1. Rotas

| Rota | Quem | Tela |
|---|---|---|
| `/entrar` | todos | Login |
| `/` | todos | Redireciona pelo papel: recepcao/gerente/dono → `/mapa`; camareira → `/limpeza` |
| `/mapa` | dono, gerente, recepcao | Mapa de suítes |
| `/limpeza` | todos | Fila de limpeza (tela principal da camareira) |
| `/caixa` | dono, gerente, recepcao | Turno atual: abrir, movimentar, fechar |
| `/cadastros/suites` | dono, gerente | Categorias e suítes |
| `/cadastros/produtos` | dono, gerente | Produtos |
| `/cadastros/tarifas` | dono, gerente | Tabela de preços: rascunho, validação, simulador, publicar |
| `/cadastros/equipe` | dono, gerente | Membros, papéis, PIN |
| `/cadastros/motivos` | dono, gerente | Motivos |
| `/meu-pin` | dono, gerente | Definir ou trocar o próprio PIN de aprovação |
| `/relatorios/turnos` | dono, gerente | Turnos fechados e diferenças |
| `/relatorios/dia` | dono, gerente | Faturamento e ocupação do dia |
| `/auditoria` | dono, gerente | Linha do tempo de eventos, com filtros |
| `/configuracoes` | dono | Dados e parâmetros do motel |

Usuário com mais de um motel escolhe o motel depois do login; a escolha fica em `localStorage` (`motelAtual`) e num seletor no cabeçalho. Rota sem permissão redireciona para `/`.

## 2. Infraestrutura de tela (construir uma vez, usar em todas)

| Peça | Arquivo | Contrato |
|---|---|---|
| Sessão | `apps/web/src/sessao/` | `useSessao()` → `{ usuario, motel, papel, sair() }`; guarda de rota `<ExigePapel papeis={[...]}>` |
| Comandos | `apps/web/src/comandos/enviar.ts` | `enviarComando(tipo, dados, aprovacao?)` → `Promise<Resultado>`; gera `id` (uuid), anexa `motelId`, `dispositivoId`, token; lança `ErroComando { codigo, detalhes }` |
| Aprovação | `apps/web/src/comandos/aprovacao.tsx` | ao receber `APROVACAO_NECESSARIA`, abre diálogo "Aprovação do gerente" (escolher aprovador + PIN) e reenvia o **mesmo** comando com **novo** `id` e `aprovacao` |
| Mensagens de erro | `apps/web/src/comandos/mensagens.ts` | mapa `codigo → texto em português`; código sem mapa mostra "Não foi possível concluir (CODIGO)" |
| Tempo real | `apps/web/src/dados/tempo-real.ts` | assina o canal privado `motel:<id>`; a cada `mudou` invalida as queries da `tabela` recebida; também `refetchInterval: 30_000` e `refetchOnWindowFocus` |
| Relógio | `apps/web/src/dados/relogio.ts` | `useAgora(intervaloMs = 15_000)` → `Date`; única fonte de "agora" das telas. Devolve `Date.now() + desvio`, onde `desvio` = relógio do servidor − relógio do navegador, medido em `GET /api/saude` ao abrir o app e a cada 10 min. Nenhuma tela chama `new Date()` ou `Date.now()` direto |
| Prévia da conta | `apps/web/src/dados/previa.ts` | `usePrevia(estadia)` → `ResultadoCalculo` via `calcularConta` local (mesmo pacote do servidor) + consumos + ajustes |
| Dinheiro | `apps/web/src/formato/dinheiro.ts` | `formatarCentavos(n)` → `R$ 1.234,56`; `lerCentavos(texto)` → inteiro ou `null`; campos de dinheiro digitam centavos da direita para a esquerda |
| Impressão | `apps/web/src/impressao/` | `imprimir(documento: DocumentoImpressao)`; única chamada de `window.print()` do projeto; CSS `@page { size: 80mm auto; margin: 0 }` |
| Dispositivo | `apps/web/src/sessao/dispositivo.ts` | uuid criado na primeira execução e guardado em `localStorage` (`dispositivoId`) |

`DocumentoImpressao` (modelo neutro, reaproveitado depois pelo agente de impressão):

```ts
type LinhaImpressao =
  | { tipo: 'texto'; texto: string; alinhamento?: 'esquerda'|'centro'|'direita'; negrito?: boolean; grande?: boolean }
  | { tipo: 'par'; esquerda: string; direita: string; negrito?: boolean }   // ex.: "Período 2h" ........ "R$ 60,00"
  | { tipo: 'separador' } | { tipo: 'espaco' }
interface DocumentoImpressao { titulo: string; linhas: LinhaImpressao[] }
```

## 3. Mapa de suítes (`/mapa`) — a tela onde a recepção vive

- Grade de cartões, ordenada por `suites.ordem`; agrupável por categoria; filtro por status; contadores no topo (livres, ocupadas, sujas…).
- Cartão: nome da suíte, categoria, rótulo/ícone/cor do status (`01-glossario-e-estados.md` §5), e:
  - `ocupada` / `conta_solicitada`: tempo decorrido (hh:mm), horário de entrada, total parcial da prévia, marca "Excedida" quando `agora > fimPrevisto`, marca "Conta há N min" e "Congelamento estourado" quando aplicável.
  - `suja` / `em_limpeza` / `manutencao`: há quanto tempo está assim.
- Sem turno aberto: faixa fixa "Abra o caixa para registrar entradas" com botão para `/caixa`; cartões não abrem entrada.
- Cabeçalho mostra estado da conexão: ponto verde (tempo real conectado), âmbar (reconectando), vermelho + faixa "Sem conexão: os dados podem estar desatualizados" quando `navigator.onLine` é falso ou a última leitura falhou. Com a faixa vermelha, botões que enviam comando ficam desabilitados.
- Toque no cartão abre o **painel da suíte** (lateral no desktop, tela cheia no celular), cujo conteúdo depende do status:

| Status | Painel |
|---|---|
| `livre` | **Entrada**: escolha da linha (lista das linhas da categoria válidas agora, com preço; ou "Automático" conforme `modo_cobranca`), pessoas (padrão 2), tipo de chegada, caixa "Maioridade conferida em documento" (obrigatória se o motel exige). Botão **Registrar entrada**. Também: **Bloquear para manutenção**. |
| `ocupada` | Resumo (entrada, decorrido, linha), **prévia da conta** item a item, lista de consumos. Ações: **Lançar consumo**, **Pedir conta**, **Alterar pessoas**, **Trocar suíte**, **Desconto/acréscimo**, **Corrigir horário**, **Cancelar estadia**. |
| `conta_solicitada` | Mesma prévia (congelada), contador do congelamento. Ações: **Lançar consumo**, **Receber e encerrar**, **Prorrogar**, **Imprimir prévia**. |
| `suja` | **Iniciar limpeza**, **Bloquear para manutenção** |
| `em_limpeza` | **Concluir limpeza** |
| `manutencao` | observação, **Liberar** |

### 3.1 Receber e encerrar

1. Mostra a prévia final: hospedagem (itens do motor), consumos, ajustes, **total**.
2. Linhas de pagamento: forma + valor; botão "restante" preenche o que falta; em dinheiro, campo "recebido" e troco calculado. Mais de uma forma é permitido.
3. **Encerrar** só habilita quando a soma dos valores = total. Envia `estadia.encerrar` com `totalEsperadoCentavos`.
4. `TOTAL_DIVERGENTE`: atualiza a prévia com o valor de `detalhes`, mostra "O valor mudou para R$ X (o tempo avançou). Confira e confirme de novo." e zera a confirmação.
5. Sucesso: mostra troco em destaque, oferece **Imprimir recibo**, fecha o painel.

### 3.2 Lançar consumo

Busca por nome + grade por grupo; toque soma 1; quantidade editável; confirma tudo de uma vez (um comando por item, em sequência; se um falhar, para e mostra quais entraram).

## 4. Fila de limpeza (`/limpeza`)

Duas seções:

- **Conferir frigobar** — suítes em `conta_solicitada` (o cliente pediu a conta e a estadia ainda está aberta). Botão **Conferir frigobar** abre a lista de produtos **sem preço** e lança consumo na estadia aberta daquela suíte (`estadia.lancar_consumo`, `origem = 'camareira'`). É a conferência antes do pagamento. Depois de encerrada a estadia não há o que lançar: divergência achada na limpeza é avisada à recepção.
- **Limpar** — suítes `em_limpeza` (as minhas no topo) e `suja` (mais antiga primeiro). Botões grandes: **Iniciar**, **Concluir**.

Camareira não vê valores em dinheiro em lugar nenhum.

## 5. Caixa (`/caixa`)

- Sem turno: formulário **Abrir turno** (fundo de troco).
- Com turno: resumo (aberto desde, fundo; entradas por forma e saldo em dinheiro **ocultos** se `fechamento_cego`), lista de movimentos, botões **Sangria**, **Suprimento**, **Despesa**, **Fechar turno**.
- Fechar: operador digita o contado por forma → `turno.fechar` → tela de resultado com esperado × declarado × diferença → **Imprimir fechamento**.

## 6. Tarifas (`/cadastros/tarifas`)

- Editor do rascunho: por categoria, lista de linhas. Formulário da linha em linguagem do dono: modalidade; "vale para entradas em": caixa "a semana inteira" **ou** uma lista de faixas, cada faixa "de [dia] [hora] até [dia] [hora]" (uma faixa = uma `JanelaSemanal`; ex.: "de domingo 18:00 até sexta 18:00"), com o atalho "repetir em vários dias" (ex.: 22:00–04:00 de segunda a quinta gera quatro faixas); preço; "dura" (N horas) ou "saída até" (hora); excedente (valor ou %), fração, tolerância; conversão ("a partir de N horas vira a linha X", "nunca cobrar mais que ela"); "usar no modo automático".
- Pessoas incluídas e pessoa extra por categoria. Datas especiais (início, fim, "cobrar como" dia da semana).
- Painel **Problemas** (resultado de `validarTabela`, ao vivo). Erro bloqueia **Publicar**; aviso não.
- **Simulador**: categoria, linha (ou automático), entrada (data/hora), saída (data/hora), pessoas → mostra itens e total, usando `calcularConta` no rascunho.
- **Publicar** pede confirmação: "Estadias em andamento continuam na tabela antiga."

## 7. Estados de interface obrigatórios em toda tela

Carregando (esqueleto), vazio (texto + ação sugerida), erro de leitura (mensagem + "Tentar de novo"), sem conexão (faixa global). Todo botão que envia comando fica desabilitado e mostra progresso enquanto o envio não termina (nunca dois envios do mesmo clique). Toda ação destrutiva ou com dinheiro tem confirmação com o valor escrito.

## 8. PWA

- `vite-plugin-pwa`, `registerType: 'prompt'`: nova versão mostra "Atualização disponível — Recarregar"; **nunca** recarrega sozinho (a recepção pode estar no meio de um recebimento).
- Precache de todo o shell. Requisições a `/api/*` e ao Supabase **não** são cacheadas pelo service worker.
- `manifest`: `display: 'standalone'`, `orientation: 'any'`, ícones 192/512/maskable, `lang: 'pt-BR'`.
- MVP **não** opera offline: sem rede, a tela abre, mostra o último estado lido e bloqueia comandos. A fila offline é a Fase 5.

## 9. Acessibilidade e ergonomia

Alvos de toque ≥ 44 px; contraste AA; status nunca só por cor (rótulo + ícone); foco visível; atalhos de teclado no mapa (setas navegam, Enter abre, Esc fecha); tema escuro padrão na recepção (turno da noite), claro disponível; números de dinheiro em fonte tabular.
