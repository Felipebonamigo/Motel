# 03 — Motor de tarifas (v1)

> Componente de maior risco do projeto. É uma **função pura**: sem banco, sem rede, sem relógio.
> Recebe a tabela de preços e os horários, devolve as linhas de cobrança.
> Fonte da verdade dos resultados: [`vetores-tarifa.json`](vetores-tarifa.json) (48 casos, já calculados e conferidos).
> A implementação só está pronta quando **todos** os vetores passam.

## 1. Onde vive e quem usa

- Pacote `packages/motor-tarifas` (TypeScript puro, zero dependências de runtime).
- Usado pelo **servidor** (valor oficial no fechamento da conta) e pelo **navegador** (prévia da conta na tela). Mesmo código nos dois.
- Proibido dentro do pacote: `Date.now()`, `new Date()` sem argumento, `Math.random()`, acesso a rede, banco, `process`, `window`. O instante "agora" é sempre parâmetro.

## 2. Unidades

| Grandeza | Representação | Regra |
|---|---|---|
| Dinheiro | inteiro em **centavos** (`number`, validado com `Number.isSafeInteger`) | nunca ponto flutuante; formatação só na interface |
| Instante | string ISO 8601 UTC (`2026-12-09T17:00:00.000Z`) na fronteira; epoch ms internamente | fuso é atributo da tabela (do motel) |
| Duração | **minutos inteiros** | `minuto = floor(epochMs / 60000)`; segundos são descartados na entrada e na saída |
| Minuto da semana | `diaSemana * 1440 + hora * 60 + minuto`, com domingo = 0 | sempre no fuso do motel; intervalo válido 0..10079 |
| Percentual | inteiro (25 = 25%) | arredondamento **meio para cima** ao centavo: `floor((2*num + den) / (2*den))` |

## 3. Tipos (contrato público do pacote)

```ts
export type Centavos = number
export type CodigoErroTarifa =
  | 'INTERVALO_INVALIDO' | 'CATEGORIA_DESCONHECIDA' | 'LINHA_INDISPONIVEL'
  | 'SEM_TARIFA' | 'TARIFA_AMBIGUA' | 'CONVERSAO_CICLICA'

export class ErroTarifa extends Error { readonly codigo: CodigoErroTarifa }

export interface JanelaSemanal { inicio: number; fim: number } // [inicio, fim) em minutos da semana
export interface DataEspecial { nome: string; inicio: string; fim: string; tratarComoDiaSemana: 0|1|2|3|4|5|6 }

export interface Categoria {
  id: string; nome: string; pessoasIncluidas: number
  pessoaExtra: { tipo: 'fixo'; valorCentavos: Centavos } | { tipo: 'percentual'; percentual: number }
}

export interface LinhaTarifa {
  id: string; categoriaId: string
  modalidade: 'periodo' | 'pernoite' | 'diaria'
  janelasEntrada: JanelaSemanal[]
  precoCentavos: Centavos
  termino: { tipo: 'duracao'; minutos: number } | { tipo: 'hora_limite'; minutoDoDia: number }
  excedente: { tipo: 'fixo'; valorCentavos: Centavos } | { tipo: 'percentual'; percentual: number }
  fracaoMin: number          // tamanho da fração do excedente (15, 30, 60...)
  toleranciaMin: number      // minutos perdoados após o término
  conversao?: { aposMin: number; paraLinhaId: string; teto: boolean }
  baseAutomatica: boolean    // candidata quando ninguém escolhe a linha (modo automático)
}

export interface TabelaPrecos {
  fuso: string               // IANA, ex.: 'America/Sao_Paulo'
  congelamentoMin: number    // minutos de congelamento após "conta solicitada"
  datasEspeciais: DataEspecial[]
  categorias: Categoria[]
  linhas: LinhaTarifa[]
}

export interface EntradaCalculo {
  tabela: TabelaPrecos
  categoriaId: string
  linhaId?: string | null    // preenchido = modo contratado; vazio = modo automático
  entrada: string            // ISO UTC
  agora: string              // ISO UTC
  contaSolicitadaEm?: string | null
  pessoas: number
}

export interface ItemConta {
  tipo: 'base' | 'excedente' | 'pessoa_extra'
  linhaTarifaId: string
  quantidade: number
  valorCentavos: Centavos    // total do item (já multiplicado pela quantidade)
}

export interface ResultadoCalculo {
  linhaInicialId: string     // linha escolhida na entrada
  linhaFinalId: string       // linha efetivamente cobrada (difere se houve conversão ou teto)
  regra: 'normal' | 'conversao' | 'teto'
  itens: ItemConta[]
  totalCentavos: Centavos
  fimPrevisto: string        // ISO UTC: quando acaba o tempo incluído da linha final
  minutosDecorridos: number
}

export function calcularConta(e: EntradaCalculo): ResultadoCalculo   // lança ErroTarifa
export function minutoLocal(instanteMs: number, fuso: string): { diaSemana: number; minutoDoDia: number }
export function validarTabela(t: TabelaPrecos): ProblemaTabela[]     // seção 6
```

## 4. Algoritmo de `calcularConta`

Passos na ordem. Cada passo tem vetores que o provam.

1. **Instante final.** `fim = agora`. Se `contaSolicitadaEm` existe **e** `agora <= contaSolicitadaEm + congelamentoMin` (comparação em ms), então `fim = contaSolicitadaEm`. Caso contrário o congelamento estourou e vale o relógio. (V36, V37, V38)
2. **Validação do intervalo.** Se `fim < entrada` → `INTERVALO_INVALIDO`. (V44) Igual é permitido e cobra o período cheio. (V43)
3. **Categoria.** Não achou → `CATEGORIA_DESCONHECIDA`. (V46)
4. **Minuto da semana da entrada.** Converter `entrada` para o fuso da tabela (`Intl.DateTimeFormat` com `timeZone`, `hourCycle: 'h23'`). Se `entrada` cai em alguma data especial (`inicio <= entrada < fim`), o dia da semana passa a ser `tratarComoDiaSemana`; o minuto do dia não muda. Usa-se a primeira data especial que casar. (V39, V40, V47, V48)
5. **Escolha da linha inicial.**
   - *Contratado* (`linhaId` informado): a linha precisa existir, ser da categoria e ter alguma janela contendo o minuto da semana da entrada. Senão → `LINHA_INDISPONIVEL`. (V19, V23, V24)
   - *Automático*: candidatas = linhas da categoria com `baseAutomatica = true` cuja janela contém a entrada. Zero → `SEM_TARIFA` (V45). Mais de uma → `TARIFA_AMBIGUA`. Exatamente uma → é ela.
   - Janela contém `m` quando: `inicio == fim` (semana inteira); ou `inicio < fim` e `inicio <= m < fim`; ou `inicio > fim` (cruza a virada da semana) e `m >= inicio || m < fim`. (V13–V16)
6. **Minutos.** `entradaMin = floor(entrada/60000)`, `fimMin = floor(fim/60000)`, `decorrido = fimMin - entradaMin`. (V41, V42)
7. **Cálculo da linha** (recursivo, profundidade máxima 3; passou disso → `CONVERSAO_CICLICA`):
   1. **Conversão:** se a linha tem `conversao` e `decorrido >= aposMin`, o resultado é o cálculo da linha destino com a **mesma entrada e o mesmo fim**; `regra = 'conversao'`. (V10, V11, V12)
   2. **Tempo incluído:** `duracao` → `minutos`. `hora_limite` → minutos da entrada até a **próxima** ocorrência daquele horário local: `d = (minutoDoDia - minutoDoDiaDaEntrada + 1440) % 1440`; se `d == 0`, `d = 1440`. (V19, V22)
   3. **Excedente:** `excedenteMin = decorrido - incluido`. Se `excedenteMin <= toleranciaMin` → 0 frações. Senão `fracoes = ceil(excedenteMin / fracaoMin)` — a tolerância perdoa, mas **não desconta**: passou dela, conta desde o término. (V03, V04, V05, V06, V33)
   4. **Valor da fração:** fixo → `valorCentavos`; percentual → `meiaParaCima(precoCentavos * percentual, 100)`. (V31, V32)
   5. **Itens:** sempre um item `base` (quantidade 1, valor = preço da linha); se `fracoes > 0`, um item `excedente` (quantidade = frações, valor = frações × valor da fração).
   6. **Teto:** se a linha tem `conversao.teto = true`, calcular também a linha destino (mesma entrada e fim). Se a soma desta linha for **estritamente maior** que a soma da destino, o resultado passa a ser o da destino, com `regra = 'teto'`. Igual não troca. (V08, V09)
8. **Pessoa extra.** `extras = max(0, pessoas - categoria.pessoasIncluidas)`. Valor unitário: fixo → `valorCentavos`; percentual → `meiaParaCima(precoBaseDaLinhaFinal * percentual, 100)`. Incide só sobre o preço base da **linha final**, nunca sobre excedente. Um item `pessoa_extra` com `linhaTarifaId` da linha final. (V25–V30)
9. **Saída.** `totalCentavos` = soma dos itens. `fimPrevisto` = `(entradaMin + incluido da linha final) * 60000` em ISO. `linhaInicialId` é a do passo 5; `linhaFinalId` é a que gerou o item `base`.

Regra de ouro: **vale a tarifa do instante de entrada.** A estadia que atravessa uma fronteira de janela não muda de linha. (V18)

## 5. Testes

### 5.1 Vetores (obrigatório, primeiro teste a existir)

`packages/motor-tarifas/test/vetores.test.ts` carrega `docs/especificacao/vetores-tarifa.json` e, para cada vetor:

- monta `tabela = { ...json.tabelaBase, fuso: vetor.fuso }`;
- se `vetor.esperado.erro` existe: espera `ErroTarifa` com esse `codigo`;
- senão: `expect(calcularConta({ tabela, ...vetor.entrada })).toEqual(vetor.esperado)` (igualdade profunda, inclusive ordem dos itens: `base`, `excedente`, `pessoa_extra`).

O arquivo JSON é copiado para o repositório **sem edição**. Vetor que falha é defeito do código, não do vetor. Se alguém achar que um vetor está errado: parar e reportar `NEEDS_CONTEXT`, não alterar o JSON.

### 5.2 Propriedades (`fast-check`)

Com tabela e entrada geradas aleatoriamente dentro dos limites da seção 6:

1. `totalCentavos` é inteiro seguro e `>= 0`; é igual à soma dos itens.
2. **Monotonicidade no tempo:** para a mesma entrada, sem conta solicitada, `agora2 >= agora1` implica `total2 >= total1` **quando a tabela não tem conversão** ou quando toda conversão tem `teto = true` e a linha destino custa pelo menos o preço base da origem.
3. **Determinismo:** mesma entrada, mesmo resultado (chamar duas vezes).
4. **Independência de fuso do processo:** resultado não muda com `process.env.TZ` (rodar a suíte com `TZ=UTC` e `TZ=Asia/Tokyo` no CI).
5. `minutosDecorridos = floor(fim/60000) - floor(entrada/60000)`.

## 6. `validarTabela` — o que o cadastro precisa barrar

Devolve lista de problemas `{ codigo, caminho, mensagem }`. Tabela com qualquer problema de severidade `erro` **não pode ser publicada**.

| Código | Severidade | Regra |
|---|---|---|
| `VALOR_INVALIDO` | erro | preço, valor de excedente, valor de pessoa extra e `pessoasIncluidas` são inteiros `>= 0`; percentuais inteiros de 0 a 1000; item vazio ou que não é objeto |
| `MINUTOS_INVALIDOS` | erro | `fracaoMin >= 1`; `toleranciaMin >= 0`; duração `>= 1`; `minutoDoDia` 0..1439; janelas 0..10079; `congelamentoMin >= 0` |
| `SEM_JANELA` | erro | toda linha tem pelo menos uma janela |
| `BASE_SOBREPOSTA` | erro | para cada categoria, janelas de linhas `baseAutomatica` não se sobrepõem (evita `TARIFA_AMBIGUA`) |
| `BASE_COM_BURACO` | aviso | para cada categoria com alguma linha `baseAutomatica`, a união das janelas cobre a semana inteira (evita `SEM_TARIFA` de madrugada) |
| `CONVERSAO_INVALIDA` | erro | `paraLinhaId` existe, é da mesma categoria, não é a própria linha, e a cadeia não tem ciclo nem mais de 3 saltos |
| `CONVERSAO_MAIS_BARATA` | aviso | preço da linha destino é menor que o da origem (preço deixa de ser monotônico) |
| `DATA_ESPECIAL_SOBREPOSTA` | erro | intervalos de datas especiais não se sobrepõem; `inicio < fim` |
| `CATEGORIA_SEM_LINHA` | aviso | categoria sem nenhuma linha |
| `ID_DUPLICADO` | erro | `id` de linha ou de categoria repetido na tabela (o motor usa a primeira ocorrência; o validador e o motor precisam olhar a mesma linha) |

Algoritmo de sobreposição: expandir cada janela em intervalos lineares sobre 0..10080 (janela que cruza a virada vira dois intervalos; `inicio == fim` vira 0..10080), ordenar por início e comparar vizinhos.

## 7. Fora do v1 (não implementar; o modelo não pode impedir)

| Item | Onde encaixa depois |
|---|---|
| Promoção, cupom, tempo bônus, cortesia condicionada | etapa nova entre os passos 7 e 8; o campo `regra` ganha valores |
| Preço por canal (balcão × reserva) | filtro extra no passo 5 |
| Preço dinâmico por ocupação | multiplicador calculado e **congelado na entrada**, entra como parâmetro |
| Excedente pela tarifa do instante em que ocorre (não o da entrada) | parâmetro da linha; hoje é sempre o da entrada |
| Suspender modalidade em data especial | novo efeito em `DataEspecial` |
| Reserva com relógio começando antes da chegada | `entrada` já é parâmetro; nada muda no motor |
| Troca de suíte / de modalidade no meio | o **comando** decide a nova `categoriaId`/`linhaId`; o motor recalcula a estadia inteira |

Desconto, acréscimo e cortesia manuais **não são do motor**: são ajustes da conta, com permissão e motivo (ver `04-comandos-e-api.md`).

## 8. Perguntas ao motel piloto que viram parâmetros ou vetores novos

1. Modo de cobrança: o cliente escolhe o período na entrada (contratado), o sistema calcula na saída (automático), ou os dois?
2. Tolerância em minutos. Passou da tolerância, cobra desde o fim do período (padrão do v1) ou só o que passou dela?
3. Fração do excedente: hora cheia, meia hora, 15 minutos?
4. Existe conversão automática (ex.: a partir de 6h vira 12h)? Existe teto ("nunca cobrar mais que o período maior")?
5. Pernoite: janela de entrada, hora-limite de saída, e o que acontece com quem chega antes da janela.
6. Pessoa extra: valor fixo ou percentual? Incide só no período ou também nas horas extras?
7. Feriado e véspera usam preço de fim de semana? Há datas com tabela própria (12/06, 31/12)?
8. Depois de pedir a conta, quantos minutos o cliente tem para sair sem voltar a tarifar?
9. Troca de suíte para outra categoria: mantém o preço ou recalcula?

Resposta diferente do padrão do v1 = **mudança architectural** (regra de dinheiro): atualizar esta especificação e os vetores com modelo forte **antes** de mexer no código.
