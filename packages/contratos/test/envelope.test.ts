import { describe, expect, test } from 'vitest'
import { ESQUEMAS_DADOS, EnvelopeComando, resolverPermissao } from '../src/index.js'

const valido = {
  id: '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b',
  tipo: 'motel.configurar',
  motelId: '11111111-1111-4111-8111-111111111111',
  dispositivoId: '22222222-2222-4222-8222-222222222222',
  dados: { nome: 'Motel Teste' },
}

describe('EnvelopeComando', () => {
  test('envelope valido passa', () => {
    expect(EnvelopeComando.safeParse(valido).success).toBe(true)
  })
  test('id que nao e uuid falha', () => {
    expect(EnvelopeComando.safeParse({ ...valido, id: 'abc' }).success).toBe(false)
  })
  test('tipo desconhecido falha', () => {
    expect(EnvelopeComando.safeParse({ ...valido, tipo: 'motel.explodir' }).success).toBe(false)
  })
})

describe('dados de motel.configurar', () => {
  const esquema = ESQUEMAS_DADOS['motel.configurar']!
  test('objeto vazio falha', () => {
    expect(esquema.safeParse({}).success).toBe(false)
  })
  test('fuso inexistente falha', () => {
    expect(esquema.safeParse({ fuso: 'Marte/Olimpo' }).success).toBe(false)
  })
  test('congelamentoMin fracionado falha', () => {
    expect(esquema.safeParse({ congelamentoMin: 1.5 }).success).toBe(false)
  })
  test('campo desconhecido falha', () => {
    expect(esquema.safeParse({ nome: 'x', senha: 'y' }).success).toBe(false)
  })
  test('campos validos passam', () => {
    expect(esquema.safeParse({ fuso: 'America/Sao_Paulo', congelamentoMin: 20, fechamentoCego: true }).success).toBe(true)
  })
})

describe('resolverPermissao (regra geral)', () => {
  test('dono configura o motel direto; os outros papeis sao negados', () => {
    expect(resolverPermissao('motel.configurar', 'dono', {})).toBe('direto')
    for (const papel of ['gerente', 'recepcao', 'camareira'] as const) {
      expect(resolverPermissao('motel.configurar', papel, {})).toBe('negado')
    }
  })
})
