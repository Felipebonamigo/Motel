import { expect, test } from 'vitest'
import { CODIGOS_ERRO, PERMISSOES, resolverPermissao, TIPOS_COMANDO, TIPOS_EVENTO, type Papel, type TipoComando } from '../src/index.js'

test('catalogo tem 28 comandos e todo comando tem permissao', () => {
  expect(TIPOS_COMANDO).toHaveLength(28)
  for (const t of TIPOS_COMANDO) expect(PERMISSOES[t].direto.length).toBeGreaterThan(0)
})

test.each<[TipoComando, Papel, object, string]>([
  ['motel.configurar', 'dono', {}, 'direto'],
  ['motel.configurar', 'gerente', {}, 'negado'],
  ['tabela.publicar', 'gerente', {}, 'negado'],
  ['estadia.abrir', 'recepcao', {}, 'direto'],
  ['estadia.abrir', 'camareira', {}, 'negado'],
  ['estadia.lancar_consumo', 'camareira', {}, 'direto'],
  ['estadia.estornar_consumo', 'recepcao', {}, 'aprovacao'],
  ['estadia.estornar_consumo', 'camareira', {}, 'negado'],
  ['estadia.ajustar', 'recepcao', {}, 'aprovacao'],
  ['estadia.cancelar', 'recepcao', {}, 'aprovacao'],
  ['estadia.corrigir_entrada', 'gerente', {}, 'direto'],
  ['caixa.movimentar', 'recepcao', { tipo: 'suprimento' }, 'direto'],
  ['caixa.movimentar', 'recepcao', { tipo: 'sangria' }, 'aprovacao'],
  ['caixa.movimentar', 'recepcao', { tipo: 'despesa' }, 'aprovacao'],
  ['caixa.movimentar', 'recepcao', {}, 'aprovacao'], // dados estranhos: o mais restritivo
  ['caixa.movimentar', 'gerente', { tipo: 'sangria' }, 'direto'],
  ['membro.criar', 'gerente', { papel: 'recepcao' }, 'direto'],
  ['membro.criar', 'gerente', { papel: 'gerente' }, 'negado'],
  ['membro.criar', 'gerente', { papel: 'dono' }, 'negado'],
  ['membro.criar', 'dono', { papel: 'dono' }, 'direto'],
  ['estadia.trocar_suite', 'recepcao', {}, 'direto'],
  ['suite.iniciar_limpeza', 'camareira', {}, 'direto'],
  ['suite.bloquear', 'camareira', {}, 'negado'],
])('%s por %s com %o = %s', (tipo, papel, dados, esperado) => expect(resolverPermissao(tipo, papel, dados)).toBe(esperado))

test('eventos: um por comando mais o de PIN incorreto, sem repeticao', () => {
  expect(TIPOS_EVENTO).toHaveLength(29)
  expect(new Set(TIPOS_EVENTO).size).toBe(29)
  expect(TIPOS_EVENTO).toContain('aprovacao.pin_incorreto')
  expect(TIPOS_EVENTO).toContain('estadia.encerrada')
})

test('codigos de erro: os da API, os de regra e os do motor, sem repeticao', () => {
  for (const c of ['ENTRADA_INVALIDA', 'NAO_AUTENTICADO', 'ID_REUTILIZADO', 'TOTAL_DIVERGENTE', 'NAO_ENCONTRADO', 'CONVERSAO_CICLICA', 'MUITAS_TENTATIVAS'])
    expect(CODIGOS_ERRO).toContain(c)
  expect(new Set(CODIGOS_ERRO).size).toBe(CODIGOS_ERRO.length)
})
