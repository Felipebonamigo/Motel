// validarTabela: o que o cadastro precisa barrar (docs/especificacao/03-motor-de-tarifas.md §6).
// Nunca lanca: a tabela vem do formulario do dono e pode estar malformada; malformado vira problema.
import { MINUTOS_SEMANA } from './janela.js'
import type { Categoria, DataEspecial, JanelaSemanal, LinhaTarifa, TabelaPrecos } from './tipos.js'

export type CodigoProblemaTabela =
  | 'VALOR_INVALIDO'
  | 'MINUTOS_INVALIDOS'
  | 'SEM_JANELA'
  | 'BASE_SOBREPOSTA'
  | 'BASE_COM_BURACO'
  | 'CONVERSAO_INVALIDA'
  | 'CONVERSAO_MAIS_BARATA'
  | 'DATA_ESPECIAL_SOBREPOSTA'
  | 'CATEGORIA_SEM_LINHA'
  | 'ID_DUPLICADO'

export interface ProblemaTabela {
  codigo: CodigoProblemaTabela
  severidade: 'erro' | 'aviso'
  caminho: string
  mensagem: string
}

const SEVERIDADE: Record<CodigoProblemaTabela, 'erro' | 'aviso'> = {
  VALOR_INVALIDO: 'erro',
  MINUTOS_INVALIDOS: 'erro',
  SEM_JANELA: 'erro',
  BASE_SOBREPOSTA: 'erro',
  BASE_COM_BURACO: 'aviso',
  CONVERSAO_INVALIDA: 'erro',
  CONVERSAO_MAIS_BARATA: 'aviso',
  DATA_ESPECIAL_SOBREPOSTA: 'erro',
  CATEGORIA_SEM_LINHA: 'aviso',
  ID_DUPLICADO: 'erro',
}

const MAX_SALTOS = 3
const inteiro = (v: unknown): v is number => Number.isSafeInteger(v)
const entre = (v: unknown, min: number, max: number) => inteiro(v) && v >= min && v <= max
const lista = <T>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : [])

/** Intervalos lineares [a, b) sobre 0..10080: janela que cruza a virada vira dois; inicio == fim vira a semana. */
function intervalos(j: JanelaSemanal): Array<[number, number]> {
  if (j.inicio === j.fim) return [[0, MINUTOS_SEMANA]]
  if (j.inicio < j.fim) return [[j.inicio, j.fim]]
  return [
    [j.inicio, MINUTOS_SEMANA],
    [0, j.fim],
  ]
}

const janelaValida = (j: JanelaSemanal | null | undefined) =>
  !!j && entre(j.inicio, 0, MINUTOS_SEMANA - 1) && entre(j.fim, 0, MINUTOS_SEMANA - 1)

export function validarTabela(t: TabelaPrecos): ProblemaTabela[] {
  const problemas: ProblemaTabela[] = []
  const add = (codigo: CodigoProblemaTabela, caminho: string, mensagem: string) =>
    problemas.push({ codigo, severidade: SEVERIDADE[codigo], caminho, mensagem })

  // elemento que nao e objeto vira problema e sai das regras seguintes (os indices dos caminhos se mantem)
  const objetos = <T>(nome: string, v: T[] | undefined | null): Array<T | null> =>
    lista(v).map((x, i) => {
      if (x !== null && typeof x === 'object') return x
      add('VALOR_INVALIDO', `${nome}[${i}]`, 'Há um item vazio ou inválido na tabela.')
      return null
    })
  const categorias = objetos<Categoria>('categorias', t?.categorias)
  const linhas = objetos<LinhaTarifa>('linhas', t?.linhas)
  const datas = objetos<DataEspecial>('datasEspeciais', t?.datasEspeciais)

  // ids unicos: o motor procura linha e categoria pelo id e usa a primeira; repetido muda o preco cobrado
  const repetidos = (nome: string, itens: Array<{ id?: unknown } | null>, oQue: string) => {
    const vistos = new Set<unknown>()
    itens.forEach((x, i) => {
      if (!x) return
      if (vistos.has(x.id)) add('ID_DUPLICADO', `${nome}[${i}].id`, `Duas ${oQue} têm o mesmo identificador.`)
      vistos.add(x.id)
    })
  }
  repetidos('categorias', categorias, 'categorias')
  repetidos('linhas', linhas, 'linhas de preço')

  if (!entre(t?.congelamentoMin, 0, Number.MAX_SAFE_INTEGER)) {
    add('MINUTOS_INVALIDOS', 'congelamentoMin', 'O congelamento da conta precisa ser um número inteiro de minutos, zero ou mais.')
  }

  // Valores das categorias
  categorias.forEach((c, i) => {
    if (!c) return
    if (!entre(c.pessoasIncluidas, 0, Number.MAX_SAFE_INTEGER))
      add('VALOR_INVALIDO', `categorias[${i}].pessoasIncluidas`, 'As pessoas incluídas precisam ser um número inteiro, zero ou mais.')
    const pe = c.pessoaExtra
    if (pe?.tipo === 'fixo') {
      if (!entre(pe.valorCentavos, 0, Number.MAX_SAFE_INTEGER))
        add('VALOR_INVALIDO', `categorias[${i}].pessoaExtra.valorCentavos`, 'O valor da pessoa extra precisa ser em centavos inteiros, zero ou mais.')
    } else if (pe?.tipo === 'percentual') {
      if (!entre(pe.percentual, 0, 1000))
        add('VALOR_INVALIDO', `categorias[${i}].pessoaExtra.percentual`, 'O percentual da pessoa extra precisa ser inteiro, de 0 a 1000.')
    } else {
      add('VALOR_INVALIDO', `categorias[${i}].pessoaExtra`, 'Escolha se a pessoa extra paga valor fixo ou percentual.')
    }
  })

  // Valores e minutos das linhas
  linhas.forEach((l, i) => {
    if (!l) return
    const c = `linhas[${i}]`
    if (!entre(l?.precoCentavos, 0, Number.MAX_SAFE_INTEGER))
      add('VALOR_INVALIDO', `${c}.precoCentavos`, 'O preço precisa ser em centavos inteiros, zero ou mais.')
    const ex = l?.excedente
    if (ex?.tipo === 'fixo') {
      if (!entre(ex.valorCentavos, 0, Number.MAX_SAFE_INTEGER))
        add('VALOR_INVALIDO', `${c}.excedente.valorCentavos`, 'O valor do excedente precisa ser em centavos inteiros, zero ou mais.')
    } else if (ex?.tipo === 'percentual') {
      if (!entre(ex.percentual, 0, 1000))
        add('VALOR_INVALIDO', `${c}.excedente.percentual`, 'O percentual do excedente precisa ser inteiro, de 0 a 1000.')
    } else {
      add('VALOR_INVALIDO', `${c}.excedente`, 'Escolha se o excedente é cobrado por valor fixo ou percentual.')
    }
    if (!entre(l?.fracaoMin, 1, Number.MAX_SAFE_INTEGER))
      add('MINUTOS_INVALIDOS', `${c}.fracaoMin`, 'A fração do excedente precisa ser de pelo menos 1 minuto.')
    if (!entre(l?.toleranciaMin, 0, Number.MAX_SAFE_INTEGER))
      add('MINUTOS_INVALIDOS', `${c}.toleranciaMin`, 'A tolerância precisa ser um número inteiro de minutos, zero ou mais.')
    const te = l?.termino
    if (te?.tipo === 'duracao') {
      if (!entre(te.minutos, 1, Number.MAX_SAFE_INTEGER))
        add('MINUTOS_INVALIDOS', `${c}.termino.minutos`, 'A duração precisa ser de pelo menos 1 minuto.')
    } else if (te?.tipo === 'hora_limite') {
      if (!entre(te.minutoDoDia, 0, 1439))
        add('MINUTOS_INVALIDOS', `${c}.termino.minutoDoDia`, 'O horário de saída precisa estar entre 00:00 e 23:59.')
    } else {
      add('MINUTOS_INVALIDOS', `${c}.termino`, 'Escolha se a linha termina por duração ou por horário de saída.')
    }
    const janelas = l?.janelasEntrada
    if (!Array.isArray(janelas) || janelas.length === 0) {
      add('SEM_JANELA', `${c}.janelasEntrada`, 'A linha precisa de pelo menos um horário de entrada.')
    } else {
      janelas.forEach((j, k) => {
        if (!entre(j?.inicio, 0, MINUTOS_SEMANA - 1))
          add('MINUTOS_INVALIDOS', `${c}.janelasEntrada[${k}].inicio`, 'O início do horário de entrada está fora da semana.')
        if (!entre(j?.fim, 0, MINUTOS_SEMANA - 1))
          add('MINUTOS_INVALIDOS', `${c}.janelasEntrada[${k}].fim`, 'O fim do horário de entrada está fora da semana.')
      })
    }
    if (l?.conversao && !entre(l.conversao.aposMin, 0, Number.MAX_SAFE_INTEGER))
      add('MINUTOS_INVALIDOS', `${c}.conversao.aposMin`, 'A conversão precisa de um número inteiro de minutos, zero ou mais.')
  })

  // Bases automaticas: sobreposicao (erro) e buraco (aviso), por categoria
  categorias.forEach((cat, ci) => {
    if (!cat) return
    const bases = linhas
      .map((l, i) => ({ l, i }))
      .filter((x): x is { l: LinhaTarifa; i: number } => !!x.l && x.l.categoriaId === cat.id && x.l.baseAutomatica === true)
    if (bases.length === 0) return
    const porLinha = bases.map(({ l, i }) => ({
      i,
      ints: lista(l.janelasEntrada).filter(janelaValida).flatMap(intervalos),
    }))
    for (let a = 0; a < porLinha.length; a++) {
      for (let b = a + 1; b < porLinha.length; b++) {
        const sobrepoe = porLinha[a]!.ints.some(([x1, y1]) => porLinha[b]!.ints.some(([x2, y2]) => x1 < y2 && x2 < y1))
        if (sobrepoe)
          add(
            'BASE_SOBREPOSTA',
            `linhas[${porLinha[b]!.i}].janelasEntrada`,
            `Duas tarifas automáticas da categoria "${cat.nome}" valem no mesmo horário; o sistema não saberia qual cobrar.`,
          )
      }
    }
    const todos = porLinha.flatMap((p) => p.ints).sort((p, q) => p[0] - q[0])
    let coberto = 0
    for (const [x, y] of todos) {
      if (x > coberto) break
      coberto = Math.max(coberto, y)
    }
    if (coberto < MINUTOS_SEMANA)
      add(
        'BASE_COM_BURACO',
        `categorias[${ci}]`,
        `Há horários da semana sem tarifa automática na categoria "${cat.nome}"; uma entrada nesse horário não terá preço.`,
      )
  })

  // Conversoes
  // primeira ocorrencia vence, como no `find` do motor
  const porId = new Map<string, LinhaTarifa>()
  for (const l of linhas) if (l && !porId.has(l.id)) porId.set(l.id, l)
  linhas.forEach((l, i) => {
    if (!l?.conversao) return
    const c = `linhas[${i}].conversao.paraLinhaId`
    const destino = porId.get(l.conversao.paraLinhaId)
    if (!destino) return void add('CONVERSAO_INVALIDA', c, 'A conversão aponta para uma linha que não existe.')
    if (destino === l) return void add('CONVERSAO_INVALIDA', c, 'A conversão não pode apontar para a própria linha.')
    if (destino.categoriaId !== l.categoriaId)
      return void add('CONVERSAO_INVALIDA', c, 'A conversão precisa apontar para uma linha da mesma categoria.')
    // cadeia: sem ciclo e no maximo MAX_SALTOS conversoes seguidas
    const vistas = new Set<LinhaTarifa>([l])
    let atual: LinhaTarifa | undefined = destino
    let saltos = 1
    while (atual?.conversao) {
      if (vistas.has(atual)) return void add('CONVERSAO_INVALIDA', c, 'As conversões formam um ciclo.')
      vistas.add(atual)
      saltos++
      if (saltos > MAX_SALTOS)
        return void add('CONVERSAO_INVALIDA', c, `A cadeia de conversões passa de ${MAX_SALTOS} saltos.`)
      atual = porId.get(atual.conversao.paraLinhaId)
    }
    if (inteiro(destino.precoCentavos) && inteiro(l.precoCentavos) && destino.precoCentavos < l.precoCentavos)
      add('CONVERSAO_MAIS_BARATA', c, 'A linha para onde a estadia converte é mais barata que a de origem; o preço pode cair com o tempo.')
  })

  // Datas especiais
  const intervalosDatas = datas.flatMap((d, i) => (d ? [{ i, a: Date.parse(d.inicio), b: Date.parse(d.fim) }] : []))
  for (const d of intervalosDatas) {
    if (!(d.a < d.b))
      add('DATA_ESPECIAL_SOBREPOSTA', `datasEspeciais[${d.i}]`, 'A data especial precisa terminar depois de começar.')
  }
  for (let x = 0; x < intervalosDatas.length; x++) {
    for (let y = x + 1; y < intervalosDatas.length; y++) {
      const p = intervalosDatas[x]!
      const q = intervalosDatas[y]!
      if (p.a < p.b && q.a < q.b && p.a < q.b && q.a < p.b)
        add('DATA_ESPECIAL_SOBREPOSTA', `datasEspeciais[${q.i}]`, 'Duas datas especiais se sobrepõem.')
    }
  }

  // Categorias sem linha
  categorias.forEach((cat, i) => {
    if (cat && !linhas.some((l) => l?.categoriaId === cat.id))
      add('CATEGORIA_SEM_LINHA', `categorias[${i}]`, `A categoria "${cat.nome}" não tem nenhuma linha de preço.`)
  })

  return problemas
}
