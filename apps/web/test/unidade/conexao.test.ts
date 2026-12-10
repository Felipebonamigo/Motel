import { describe, expect, test } from 'vitest'
import { ErroLeitura, estadoDaConexao, falhaDeRede } from '../../src/dados/conexao.js'

describe('estadoDaConexao (05-telas-e-fluxos.md §3)', () => {
  const base = { online: true, ultimaLeituraFalhou: false, canalConectado: true }

  test('online, leitura ok, canal conectado: conectado', () => {
    expect(estadoDaConexao(base)).toBe('conectado')
  })

  test('online, leitura ok, canal fora: reconectando', () => {
    expect(estadoDaConexao({ ...base, canalConectado: false })).toBe('reconectando')
  })

  test('navegador offline: sem_conexao, mesmo com canal marcado conectado', () => {
    expect(estadoDaConexao({ ...base, online: false })).toBe('sem_conexao')
  })

  test('ultima leitura falhou: sem_conexao', () => {
    expect(estadoDaConexao({ ...base, ultimaLeituraFalhou: true })).toBe('sem_conexao')
  })
})

describe('falhaDeRede: so rede/servidor derruba a conexao, nao um 4xx da consulta', () => {
  test.each([
    ['fetch rejeitado (TypeError)', new TypeError('Failed to fetch'), true],
    ['status 0', new ErroLeitura('x', 0), true],
    ['status 503', new ErroLeitura('x', 503), true],
    ['status 500', new ErroLeitura('x', 500), true],
    ['status 403 (RLS/permissao)', new ErroLeitura('x', 403), false],
    ['status 400', new ErroLeitura('x', 400), false],
    ['outro erro', new Error('x'), false],
  ])('%s', (_n, erro, esperado) => {
    expect(falhaDeRede(erro)).toBe(esperado)
  })
})
