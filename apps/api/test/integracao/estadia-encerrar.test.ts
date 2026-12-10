import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let proxima = 10

type Usuario = Cenario['recepcao']
interface Pag {
  id?: string
  forma: 'dinheiro' | 'pix' | 'debito' | 'credito'
  valorCentavos: number
  recebidoCentavos?: number
}

// Cada caso usa a sua suite e abre a estadia no relogio padrao; "aos +N" = api.relogio.avancar(N).
async function novaEstadia(opcoes: { linhaId?: string | null; pessoas?: number } = {}) {
  const [s] = await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem)
    values (${c.motel.id}, ${c.categorias.std}, ${'E' + proxima}, ${proxima}) returning id`
  proxima++
  const suiteId = s!.id as string
  api.relogio.definir(INSTANTE_INICIAL)
  const id = randomUUID()
  const r = await api.enviar(c.recepcao, 'estadia.abrir', {
    id,
    suiteId,
    linhaId: opcoes.linhaId === undefined ? 'std-2h-semana' : opcoes.linhaId,
    pessoas: opcoes.pessoas ?? 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  expect(r.status).toBe(200)
  return { id, suiteId }
}
const pag = (p: Pag) => ({ id: p.id ?? randomUUID(), recebidoCentavos: p.recebidoCentavos ?? p.valorCentavos, ...p })
const encerrar = (u: Usuario, estadiaId: string, totalEsperadoCentavos: number, pagamentos: Pag[], extra: Record<string, unknown> = {}) =>
  api.enviar(u, 'estadia.encerrar', { estadiaId, totalEsperadoCentavos, pagamentos: pagamentos.map(pag) }, extra)
const estadia = async (id: string) => (await sqlAdmin`select * from estadias where id = ${id}`)[0]!
const statusSuite = async (id: string) => (await sqlAdmin`select status from suites where id = ${id}`)[0]!.status
const pagamentos = async (estadiaId: string) => await sqlAdmin`select * from pagamentos where estadia_id = ${estadiaId}`
const lancar = async (estadiaId: string, produtoId: string, quantidade: number) => {
  const id = randomUUID()
  expect((await api.enviar(c.recepcao, 'estadia.lancar_consumo', { id, estadiaId, produtoId, quantidade })).status).toBe(200)
  return id
}

let turnoRecepcao: string

beforeAll(async () => {
  c = await criarCenario()
  api.relogio.definir(INSTANTE_INICIAL)
  const t = await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })
  expect(t.status).toBe(200)
  turnoRecepcao = t.corpo.resultado.turnoId
})

describe('estadia.encerrar', () => {
  test('a: aos +125 (dentro da tolerancia): total 6000, estadia encerrada, suite suja, 1 pagamento no turno do ator', async () => {
    const { id, suiteId } = await novaEstadia()
    api.relogio.avancar(125)
    const envio = randomUUID()
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }], { id: envio })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toMatchObject({ estadiaId: id, totalCentavos: 6000, trocoCentavos: 0 })
    expect(r.corpo.resultado.calculo.regra).toBe('normal')
    const e = await estadia(id)
    expect(e).toMatchObject({ status: 'encerrada', encerrada_por: c.recepcao.id, total_centavos: 6000, total_hospedagem_centavos: 6000 })
    expect((e.saida_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect(e.calculo).not.toBeNull()
    expect(await statusSuite(suiteId)).toBe('suja')
    const ps = await pagamentos(id)
    expect(ps).toHaveLength(1)
    expect(ps[0]).toMatchObject({ turno_id: turnoRecepcao, forma: 'pix', valor_centavos: 6000, recebido_por: c.recepcao.id })

    // m: reenviar o mesmo envelope devolve o resultado gravado, sem segundo pagamento
    const de_novo = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }], { id: envio })
    expect(de_novo.status).toBe(200)
    expect(de_novo.corpo.resultado).toEqual(r.corpo.resultado)
    expect(await pagamentos(id)).toHaveLength(1)

    // l: envelope novo sobre estadia ja encerrada
    const l = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(l.status).toBe(409)
    expect(l.corpo.erro.codigo).toBe('ESTADIA_NAO_ABERTA')
  })

  test('b: aos +131 em dinheiro 8000 recebido 10000: troco 2000', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(131)
    const r = await encerrar(c.recepcao, id, 8000, [{ forma: 'dinheiro', valorCentavos: 8000, recebidoCentavos: 10000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(8000)
    expect(r.corpo.resultado.trocoCentavos).toBe(2000)
  })

  test('c: consumos 2 Agua + 1 Cerveja: hospedagem 6000 + consumo 2200', async () => {
    const { id } = await novaEstadia()
    await lancar(id, c.produtos.agua, 2)
    await lancar(id, c.produtos.cerveja, 1)
    api.relogio.avancar(125)
    const r = await encerrar(c.recepcao, id, 8200, [
      { forma: 'pix', valorCentavos: 5000 },
      { forma: 'dinheiro', valorCentavos: 3200, recebidoCentavos: 3200 },
    ])
    expect(r.status).toBe(200)
    expect(await estadia(id)).toMatchObject({ total_hospedagem_centavos: 6000, total_consumo_centavos: 2200, total_centavos: 8200 })
    expect(await pagamentos(id)).toHaveLength(2)
  })

  test('d: total esperado diferente: 409 TOTAL_DIVERGENTE com o total do servidor; nada gravado', async () => {
    const { id, suiteId } = await novaEstadia()
    api.relogio.avancar(131)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TOTAL_DIVERGENTE')
    expect(r.corpo.erro.detalhes.totalCentavos).toBe(8000)
    expect((await estadia(id)).status).toBe('aberta')
    expect(await pagamentos(id)).toHaveLength(0)
    expect(await statusSuite(suiteId)).toBe('ocupada')
  })

  test('e: pagamentos que nao somam o total: 409 PAGAMENTO_DIVERGENTE; nada gravado', async () => {
    const { id, suiteId } = await novaEstadia()
    api.relogio.avancar(125)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 5000 }])
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('PAGAMENTO_DIVERGENTE')
    expect((await estadia(id)).status).toBe('aberta')
    expect(await pagamentos(id)).toHaveLength(0)
    expect(await statusSuite(suiteId)).toBe('ocupada')
  })

  test('f: conta solicitada aos +115, encerrar aos +128: total congelado 6000', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(115)
    expect((await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: id })).status).toBe(200)
    api.relogio.avancar(13)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(6000)
  })

  test('g: conta solicitada aos +115, encerrar aos +131: congelamento estourou, total 8000', async () => {
    const { id, suiteId } = await novaEstadia()
    api.relogio.avancar(115)
    expect((await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: id })).status).toBe(200)
    api.relogio.avancar(16)
    const r = await encerrar(c.recepcao, id, 8000, [{ forma: 'pix', valorCentavos: 8000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(8000)
    expect(await statusSuite(suiteId)).toBe('suja') // de conta_solicitada tambem
  })

  test('g2: conta solicitada aos +125, encerrar aos +135: congelado em 6000 (sem congelamento seria 8000)', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(125)
    expect((await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: id })).status).toBe(200)
    api.relogio.avancar(10)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(6000)
  })

  test('h: 3 pessoas aos +60: item pessoa_extra 3000', async () => {
    const { id } = await novaEstadia({ pessoas: 3 })
    api.relogio.avancar(60)
    const r = await encerrar(c.recepcao, id, 9000, [{ forma: 'pix', valorCentavos: 9000 }])
    expect(r.status).toBe(200)
    const itens = r.corpo.resultado.calculo.itens as Array<{ tipo: string; valorCentavos: number }>
    expect(itens.find((i) => i.tipo === 'pessoa_extra')?.valorCentavos).toBe(3000)
  })

  test('i: desconto 6000 (gerente): total 0 com pagamentos vazios', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const a = await api.enviar(c.gerente, 'estadia.ajustar', { id: randomUUID(), estadiaId: id, tipo: 'desconto', valorCentavos: 6000, motivoId: c.motivos.desconto })
    expect(a.status).toBe(200)
    const r = await encerrar(c.recepcao, id, 0, [])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(0)
    expect(await pagamentos(id)).toHaveLength(0)
    expect(await estadia(id)).toMatchObject({ status: 'encerrada', total_ajustes_centavos: -6000 })
  })

  test('j: consumo estornado fica fora do total', async () => {
    const { id } = await novaEstadia()
    const consumoId = await lancar(id, c.produtos.cerveja, 1)
    expect((await api.enviar(c.gerente, 'estadia.estornar_consumo', { consumoId, motivoId: c.motivos.estorno })).status).toBe(200)
    api.relogio.avancar(60)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(200)
    expect((await estadia(id)).total_consumo_centavos).toBe(0)
  })

  test('k: automatico aos +365: regra conversao, linha final std-12h-semana', async () => {
    const { id } = await novaEstadia({ linhaId: null })
    api.relogio.avancar(365)
    const r = await encerrar(c.recepcao, id, 12000, [{ forma: 'pix', valorCentavos: 12000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.calculo.regra).toBe('conversao')
    expect(r.corpo.resultado.calculo.linhaFinalId).toBe('std-12h-semana')
  })

  test('n: ator sem turno aberto: 409 SEM_TURNO_ABERTO; nada gravado', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const r = await encerrar(c.recepcao2, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TURNO_ABERTO')
    expect((await estadia(id)).status).toBe('aberta')
  })

  test('p: recepcao2 (turno proprio) encerra estadia aberta pela recepcao: pagamento no turno dela', async () => {
    const t = await api.enviar(c.recepcao2, 'turno.abrir', { fundoTrocoCentavos: 0 })
    expect(t.status).toBe(200)
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const r = await encerrar(c.recepcao2, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(200)
    const [p] = await pagamentos(id)
    expect(p!.turno_id).toBe(t.corpo.resultado.turnoId)
    expect(p!.turno_id).not.toBe(turnoRecepcao)
    expect((await estadia(id)).encerrada_por).toBe(c.recepcao2.id)
  })

  test('q: dois encerramentos simultaneos (Promise.all): uma 200, uma 409, 1 pagamento', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const [r1, r2] = await Promise.all([
      encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }]),
      encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }]),
    ])
    expect([r1.status, r2.status].sort()).toEqual([200, 409])
    expect(await pagamentos(id)).toHaveLength(1)
  })

  test('q2: concorrente vencedor (conexao admin) segura a estadia; o encerramento espera na trava e volta 409 ESTADIA_NAO_ABERTA', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    let resposta: ReturnType<typeof encerrar> | undefined
    let respondeu = false
    await sqlAdmin.begin(async (t) => {
      await t`select id from estadias where id = ${id} for update`
      resposta = encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
      void resposta.then(() => (respondeu = true))
      await new Promise((ok) => setTimeout(ok, 400))
      expect(respondeu).toBe(false) // bloqueada na trava: sem for update ela ja teria respondido
      await t`update estadias set status = 'encerrada', saida_em = entrada_em + interval '1 hour', encerrada_por = ${c.recepcao.id},
        calculo = '{}'::jsonb, total_hospedagem_centavos = 0, total_consumo_centavos = 0, total_ajustes_centavos = 0, total_centavos = 0
        where id = ${id}`
    })
    const r = await resposta!
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ESTADIA_NAO_ABERTA')
    expect(await pagamentos(id)).toHaveLength(0)
  })

  test('r: cartao com recebido maior que o valor: 400 ENTRADA_INVALIDA', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'credito', valorCentavos: 6000, recebidoCentavos: 7000 }])
    expect(r.status).toBe(400)
    expect(r.corpo.erro.codigo).toBe('ENTRADA_INVALIDA')
  })

  test('s: camareira: 403', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(60)
    const r = await encerrar(c.camareira, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(403)
  })

  // por ultimo: publica tabela nova, que valeria para as estadias abertas depois
  test('o: tabela nova publicada depois da entrada nao vale para a estadia', async () => {
    const { id } = await novaEstadia()
    api.relogio.avancar(30)
    const [t] = await sqlAdmin`select conteudo from tabelas_preco where id = ${c.tabelaId}`
    const conteudo = structuredClone(t!.conteudo) as { linhas: Array<{ id: string; precoCentavos?: number; [k: string]: unknown }> }
    const linha = conteudo.linhas.find((l) => l.id === 'std-2h-semana')!
    const campo = Object.keys(linha).find((k) => linha[k] === 6000)
    expect(campo).toBeDefined()
    linha[campo!] = 9999
    const rasc = await api.enviar(c.dono, 'tabela.salvar_rascunho', { conteudo })
    expect(rasc.status).toBe(200)
    expect((await api.enviar(c.dono, 'tabela.publicar', { id: rasc.corpo.resultado.id })).status).toBe(200)
    api.relogio.avancar(30)
    const r = await encerrar(c.recepcao, id, 6000, [{ forma: 'pix', valorCentavos: 6000 }])
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(6000)
  })
})

