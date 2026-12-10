import { expect, test } from 'vitest'
import { donoDoCacheSessao, interpretarCacheSessao, serializarCacheSessao } from '../../src/sessao/cache-sessao.js'

const moteis = [{ id: 'm1', nome: 'Motel Demo', slug: 'demo', papel: 'recepcao' as const }]

test('o que foi gravado volta para o mesmo usuario', () => {
  expect(interpretarCacheSessao(serializarCacheSessao('u1', moteis), 'u1')).toEqual(moteis)
})
test('cache de outro usuario e ignorado', () => {
  expect(interpretarCacheSessao(serializarCacheSessao('u1', moteis), 'u2')).toBeNull()
})
test('sem cache ou JSON corrompido devolve null', () => {
  expect(interpretarCacheSessao(null, 'u1')).toBeNull()
  expect(interpretarCacheSessao('{nao e json', 'u1')).toBeNull()
  expect(interpretarCacheSessao('42', 'u1')).toBeNull()
})
test('formato errado ou papel desconhecido e ignorado', () => {
  expect(interpretarCacheSessao(JSON.stringify({ usuarioId: 'u1', moteis: 'x' }), 'u1')).toBeNull()
  expect(interpretarCacheSessao(JSON.stringify({ usuarioId: 'u1', moteis: [{ id: 'm1', nome: 'A', slug: 'a', papel: 'admin' }] }), 'u1')).toBeNull()
  expect(interpretarCacheSessao(JSON.stringify({ usuarioId: 'u1', moteis: [{ id: 'm1', nome: 'A' }] }), 'u1')).toBeNull()
})
test('so guarda id, nome, slug e papel de cada motel', () => {
  const bruto = serializarCacheSessao('u1', [{ ...moteis[0]!, extra: 'segredo' } as never])
  expect(bruto).not.toContain('segredo')
})

test('dono do cache: id gravado, ou null se ausente/corrompido', () => {
  expect(donoDoCacheSessao(serializarCacheSessao('u1', moteis))).toBe('u1')
  expect(donoDoCacheSessao(null)).toBeNull()
  expect(donoDoCacheSessao('{nao e json')).toBeNull()
  expect(donoDoCacheSessao(JSON.stringify({ usuarioId: 7, moteis: [] }))).toBeNull()
})
