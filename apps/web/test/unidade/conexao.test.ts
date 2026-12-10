import { describe, expect, test } from 'vitest'
import { estadoDaConexao } from '../../src/dados/conexao.js'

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
