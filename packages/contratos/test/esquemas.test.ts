import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { ESQUEMAS_DADOS, EsquemaConteudoTabela, montarTabela, TIPOS_COMANDO, type TipoComando } from '../src/index.js'

const u = () => randomUUID()
const tabelaBase = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../../docs/especificacao/vetores-tarifa.json', import.meta.url)), 'utf8'),
).tabelaBase as Record<string, unknown>
const { congelamentoMin, ...semCongelamento } = tabelaBase
const conteudo = Object.fromEntries(Object.entries(semCongelamento).filter(([k]) => k !== 'fuso'))

// Para cada comando: um exemplo valido e invalidos da tabela da Task 7 (o "campo a mais" e automatico).
const CASOS: Record<TipoComando, { valido: object; invalidos: object[] }> = {
  'motel.configurar': { valido: { nome: 'Motel X' }, invalidos: [{}, { congelamentoMin: 1.5 }] },
  'membro.criar': {
    valido: { nome: 'Recepção Um', login: 'recepcao.um', senhaInicial: 'senha-boa-1', papel: 'recepcao' },
    invalidos: [
      { nome: 'X', login: 'Com Espaço', senhaInicial: 'senha-boa-1', papel: 'recepcao' },
      { nome: 'X', login: 'ab', senhaInicial: 'senha-boa-1', papel: 'recepcao' },
      { nome: 'X', login: 'login.ok', senhaInicial: 'curta', papel: 'recepcao' },
      { nome: 'X', login: 'login.ok', senhaInicial: 'senha-boa-1', papel: 'admin' },
    ],
  },
  'membro.alterar': { valido: { membroId: u(), ativo: false }, invalidos: [{ membroId: u() }, { membroId: 'x', ativo: true }] },
  'membro.definir_pin': { valido: { pin: '1234' }, invalidos: [{ pin: '12a4' }, { pin: '123' }, { pin: '123456789' }] },
  'categoria.salvar': {
    valido: { nome: 'Luxo', ordem: 1, ativa: true },
    invalidos: [{ nome: '', ordem: 1, ativa: true }, { nome: 'Luxo', ordem: 10000, ativa: true }],
  },
  'suite.salvar': {
    valido: { id: u(), nome: '101', categoriaId: u(), ordem: 0, ativa: true },
    invalidos: [{ nome: '101', categoriaId: 'x', ordem: 0, ativa: true }, { nome: '101', categoriaId: u(), ordem: -1, ativa: true }],
  },
  'produto.salvar': {
    valido: { nome: 'Água', grupo: 'Bebidas', precoCentavos: 500, tipoFiscal: 'mercadoria', ativo: true },
    invalidos: [
      { nome: 'Água', grupo: 'Bebidas', precoCentavos: 5.5, tipoFiscal: 'mercadoria', ativo: true },
      { nome: 'Água', grupo: 'Bebidas', precoCentavos: 500, tipoFiscal: 'outro', ativo: true },
    ],
  },
  'motivo.salvar': {
    valido: { tipo: 'sangria', descricao: 'Depósito no banco', ativo: true },
    invalidos: [{ tipo: 'suprimento', descricao: 'x', ativo: true }, { tipo: 'desconto', descricao: '', ativo: true }],
  },
  'tabela.salvar_rascunho': { valido: { conteudo }, invalidos: [{ conteudo: { ...conteudo, linhas: 'x' } }, {}] },
  'tabela.publicar': { valido: { id: u() }, invalidos: [{ id: '1' }, {}] },
  'turno.abrir': { valido: { fundoTrocoCentavos: 10000 }, invalidos: [{ fundoTrocoCentavos: 10.5 }, { fundoTrocoCentavos: -1 }] },
  'turno.fechar': {
    valido: { declarado: { dinheiro: 1, pix: 0, debito: 0, credito: 0 } },
    invalidos: [{ declarado: { dinheiro: 1, pix: 0, debito: 0 } }, { declarado: { dinheiro: 1, pix: 0, debito: 0, credito: 0, cheque: 0 } }],
  },
  'caixa.movimentar': {
    valido: { id: u(), tipo: 'sangria', valorCentavos: 5000, motivoId: u() },
    invalidos: [{ id: u(), tipo: 'saque', valorCentavos: 5000 }, { id: u(), tipo: 'suprimento', valorCentavos: 0 }],
  },
  'estadia.abrir': {
    valido: { id: u(), suiteId: u(), linhaId: 'std-2h-semana', pessoas: 2, tipoChegada: 'carro', maioridadeConferida: true },
    invalidos: [
      { id: u(), suiteId: u(), pessoas: 0, tipoChegada: 'carro', maioridadeConferida: true },
      { id: u(), suiteId: u(), pessoas: 2, tipoChegada: 'aviao', maioridadeConferida: true },
    ],
  },
  'estadia.lancar_consumo': {
    valido: { id: u(), estadiaId: u(), produtoId: u(), quantidade: 2 },
    invalidos: [{ id: u(), estadiaId: u(), produtoId: u(), quantidade: 0 }, { id: u(), estadiaId: u(), produtoId: u(), quantidade: 100 }],
  },
  'estadia.estornar_consumo': { valido: { consumoId: u(), motivoId: u() }, invalidos: [{ consumoId: u() }, { consumoId: u(), motivoId: 'x' }] },
  'estadia.alterar_pessoas': { valido: { estadiaId: u(), pessoas: 3 }, invalidos: [{ estadiaId: u(), pessoas: 21 }, { estadiaId: u(), pessoas: 2.5 }] },
  'estadia.solicitar_conta': { valido: { estadiaId: u() }, invalidos: [{}, { estadiaId: 'x' }] },
  'estadia.prorrogar': { valido: { estadiaId: u() }, invalidos: [{}, { estadiaId: 1 }] },
  'estadia.ajustar': {
    valido: { id: u(), estadiaId: u(), tipo: 'desconto', valorCentavos: 1000, motivoId: u() },
    invalidos: [
      { id: u(), estadiaId: u(), tipo: 'brinde', valorCentavos: 1000, motivoId: u() },
      { id: u(), estadiaId: u(), tipo: 'desconto', valorCentavos: 0, motivoId: u() },
    ],
  },
  'estadia.trocar_suite': {
    valido: { estadiaId: u(), novaSuiteId: u(), manterTarifa: true, motivoId: u() },
    invalidos: [{ estadiaId: u(), novaSuiteId: u(), manterTarifa: 'sim', motivoId: u() }, { estadiaId: u(), novaSuiteId: u(), motivoId: u() }],
  },
  'estadia.corrigir_entrada': {
    valido: { estadiaId: u(), novaEntradaEm: '2026-12-09T17:00:00.000Z', motivoId: u() },
    invalidos: [
      { estadiaId: u(), novaEntradaEm: '2026-12-09 17:00', motivoId: u() },
      { estadiaId: u(), novaEntradaEm: '2026-12-09T14:00:00-03:00', motivoId: u() },
    ],
  },
  'estadia.encerrar': {
    valido: {
      estadiaId: u(),
      totalEsperadoCentavos: 6000,
      pagamentos: [
        { id: u(), forma: 'dinheiro', valorCentavos: 4000, recebidoCentavos: 5000 },
        { id: u(), forma: 'pix', valorCentavos: 2000, recebidoCentavos: 2000 },
      ],
    },
    invalidos: [
      { estadiaId: u(), totalEsperadoCentavos: 6000, pagamentos: [{ id: u(), forma: 'credito', valorCentavos: 6000, recebidoCentavos: 7000 }] },
      { estadiaId: u(), totalEsperadoCentavos: 6000, pagamentos: [{ id: u(), forma: 'dinheiro', valorCentavos: 6000, recebidoCentavos: 5000 }] },
    ],
  },
  'estadia.cancelar': { valido: { estadiaId: u(), motivoId: u() }, invalidos: [{ estadiaId: u() }, { motivoId: u() }] },
  'suite.iniciar_limpeza': { valido: { id: u(), suiteId: u() }, invalidos: [{ suiteId: u() }, { id: u(), suiteId: 'x' }] },
  'suite.concluir_limpeza': { valido: { suiteId: u() }, invalidos: [{}, { suiteId: 'x' }] },
  'suite.bloquear': { valido: { suiteId: u(), observacao: 'Ar quebrado' }, invalidos: [{ suiteId: u() }, { suiteId: u(), observacao: '   ' }] },
  'suite.liberar': { valido: { suiteId: u() }, invalidos: [{}, { suiteId: '' }] },
}

describe.each(TIPOS_COMANDO)('%s', (tipo) => {
  const esquema = ESQUEMAS_DADOS[tipo]!
  const { valido, invalidos } = CASOS[tipo]
  test('tem schema', () => expect(esquema).toBeDefined())
  test('exemplo valido passa', () => expect(esquema.safeParse(valido).error).toBeUndefined())
  test('campo a mais falha', () => expect(esquema.safeParse({ ...valido, intruso: 1 }).success).toBe(false))
  test.each(invalidos)('invalido %o falha', (d) => expect(esquema.safeParse(d).success).toBe(false))
})

describe('casos obrigatorios', () => {
  const encerrar = ESQUEMAS_DADOS['estadia.encerrar']!
  test('encerrar sem pagamentos (total zero) e valido', () => {
    expect(encerrar.safeParse({ estadiaId: u(), totalEsperadoCentavos: 0, pagamentos: [] }).success).toBe(true)
  })
  test('encerrar com id de pagamento repetido e invalido', () => {
    const id = u()
    const p = { id, forma: 'pix', valorCentavos: 100, recebidoCentavos: 100 }
    expect(encerrar.safeParse({ estadiaId: u(), totalEsperadoCentavos: 200, pagamentos: [p, p] }).success).toBe(false)
  })
  test('membro.criar aceita e-mail como login', () => {
    expect(
      ESQUEMAS_DADOS['membro.criar']!.safeParse({ nome: 'Dona', login: 'dona@exemplo.test', senhaInicial: 'senha-boa-1', papel: 'dono' }).success,
    ).toBe(true)
  })
  test('estadia.abrir sem linha (automatico) e valido', () => {
    const d = { id: u(), suiteId: u(), linhaId: null, pessoas: 2, tipoChegada: 'moto', maioridadeConferida: false }
    expect(ESQUEMAS_DADOS['estadia.abrir']!.safeParse(d).success).toBe(true)
  })
  test('conteudo da tabela dos vetores e montarTabela devolve a tabela original', () => {
    const r = EsquemaConteudoTabela.safeParse(conteudo)
    expect(r.error).toBeUndefined()
    expect(montarTabela(r.data!, { fuso: 'America/Sao_Paulo', congelamentoMin: congelamentoMin as number })).toEqual({
      ...tabelaBase,
      fuso: 'America/Sao_Paulo',
    })
  })
})
