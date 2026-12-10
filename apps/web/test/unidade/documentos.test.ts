import { describe, expect, it } from 'vitest'
import { montarFechamento, montarPrevia, montarRecibo } from '../../src/impressao/documentos.js'
import type { LinhaDaConta } from '../../src/telas/mapa/linhas-da-conta.js'

const motel = { nome: 'Motel Demo', fuso: 'America/Sao_Paulo' }
const agora = new Date('2026-12-10T18:30:00Z') // 15:30 em São Paulo
const linhas: LinhaDaConta[] = [
  { chave: 'item-0', rotulo: 'Luxo 3h', valorCentavos: 15000, estornado: false },
  { chave: 'consumo-1', rotulo: 'Água 500 × 2', valorCentavos: 1000, estornado: false },
  { chave: 'consumo-2', rotulo: 'Cerveja × 1', valorCentavos: 1200, estornado: true },
]

describe('montarRecibo', () => {
  const doc = montarRecibo({
    motel,
    suiteNome: '201',
    agora,
    linhas,
    totalCentavos: 16000,
    pagamentos: [
      { forma: 'pix', valorCentavos: 10000, recebidoCentavos: 10000 },
      { forma: 'dinheiro', valorCentavos: 6000, recebidoCentavos: 10000 },
    ],
    trocoCentavos: 4000,
  })

  it('traz motel no topo, data e hora no fuso do motel e o aviso fiscal', () => {
    expect(doc.linhas[0]).toMatchObject({ tipo: 'texto', texto: 'Motel Demo' })
    expect(doc.linhas).toContainEqual(
      expect.objectContaining({ tipo: 'texto', texto: expect.stringContaining('10/12 15:30') }),
    )
    expect(doc.linhas).toContainEqual(expect.objectContaining({ texto: 'Não é documento fiscal' }))
  })

  it('tem um par por item da conta (sem os estornados), um por pagamento, total e troco', () => {
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Luxo 3h', direita: 'R$ 150,00' })
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Água 500 × 2',
      direita: 'R$ 10,00',
    })
    expect(JSON.stringify(doc)).not.toContain('Cerveja')
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Total',
      direita: 'R$ 160,00',
      negrito: true,
    })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Pix', direita: 'R$ 100,00' })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Dinheiro', direita: 'R$ 60,00' })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Troco', direita: 'R$ 40,00' })
  })

  it('não leva dado de hóspede', () => {
    const texto = JSON.stringify(doc).toLowerCase()
    for (const proibido of ['placa', 'cpf', 'nome do cliente'])
      expect(texto).not.toContain(proibido)
  })
})

describe('montarPrevia', () => {
  it('lista a conta e o total, e deixa claro que não é recibo', () => {
    const doc = montarPrevia({ motel, suiteNome: '201', agora, linhas, totalCentavos: 16000 })
    expect(doc.titulo).toBe('Prévia da conta')
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Total',
      direita: 'R$ 160,00',
      negrito: true,
    })
    expect(doc.linhas).toContainEqual(expect.objectContaining({ texto: 'Não é documento fiscal' }))
    expect(JSON.stringify(doc)).not.toContain('Cerveja')
  })
})

describe('montarFechamento', () => {
  it('tem esperado e declarado por forma e a diferença', () => {
    const doc = montarFechamento({
      motel,
      agora,
      esperado: { dinheiro: 10000, pix: 8000, debito: 0, credito: 2000 },
      declarado: { dinheiro: 9500, pix: 8000, debito: 0, credito: 2000 },
      diferencaCentavos: -500,
    })
    expect(doc.titulo).toBe('Fechamento de turno')
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Dinheiro esperado',
      direita: 'R$ 100,00',
    })
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Dinheiro declarado',
      direita: 'R$ 95,00',
    })
    expect(doc.linhas).toContainEqual({
      tipo: 'par',
      esquerda: 'Diferença',
      direita: '-R$ 5,00',
      negrito: true,
    })
  })
})

describe('recibo segue o servidor', () => {
  it('quando a prévia do cliente difere do total do servidor, os itens impressos somam o Total', () => {
    // prévia congelada no clique somava 16000; o servidor encerrou em 17500
    const doc = montarRecibo({
      motel,
      suiteNome: '201',
      agora,
      linhas,
      totalCentavos: 17500,
      pagamentos: [{ forma: 'pix', valorCentavos: 17500, recebidoCentavos: 17500 }],
      trocoCentavos: 0,
    })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Total', direita: 'R$ 175,00', negrito: true })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Diferença de conferência', direita: 'R$ 15,00' })
  })

  it('só Pix: troco zero', () => {
    const doc = montarRecibo({
      motel,
      suiteNome: '201',
      agora,
      linhas,
      totalCentavos: 16000,
      pagamentos: [{ forma: 'pix', valorCentavos: 16000, recebidoCentavos: 16000 }],
      trocoCentavos: 0,
    })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Troco', direita: 'R$ 0,00' })
    expect(JSON.stringify(doc)).not.toContain('Diferença de conferência')
  })
})

describe('prévia com desconto', () => {
  it('mostra o desconto como valor negativo', () => {
    const doc = montarPrevia({
      motel,
      suiteNome: '201',
      agora,
      linhas: [...linhas, { chave: 'ajuste-1', rotulo: 'Desconto', valorCentavos: -500, estornado: false }],
      totalCentavos: 15500,
    })
    expect(doc.linhas).toContainEqual({ tipo: 'par', esquerda: 'Desconto', direita: '-R$ 5,00' })
  })
})
