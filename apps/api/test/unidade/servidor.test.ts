import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { criarServidor } from '../../src/servidor.js'

let pasta: string

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), 'web-'))
  writeFileSync(join(pasta, 'index.html'), '<html>shell</html>')
  mkdirSync(join(pasta, 'assets'))
  writeFileSync(join(pasta, 'assets', 'a.js'), 'console.log(1)')
  writeFileSync(join(pasta, 'sw.js'), 'self')
  writeFileSync(join(pasta, 'manifest.webmanifest'), '{}')
})
afterAll(() => rmSync(pasta, { recursive: true, force: true }))

describe('criarServidor', () => {
  test('rota da SPA devolve index.html sem cache', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/mapa')
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('<html>shell</html>')
    expect(r.headers.get('cache-control')).toBe('no-cache')
  })

  test('raiz devolve index.html sem cache', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/')
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('<html>shell</html>')
    expect(r.headers.get('cache-control')).toBe('no-cache')
  })

  test('assets com hash ficam em cache imutavel', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/assets/a.js')
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('console.log(1)')
    expect(r.headers.get('cache-control')).toContain('immutable')
  })

  test.each(['/sw.js', '/manifest.webmanifest'])('%s sem cache', async (rota) => {
    const r = await criarServidor({ pastaWeb: pasta }).request(rota)
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-cache')
  })

  test.each(['/entrar', '/assets/a.js', '/api/saude'])('%s sai com cabecalhos de seguranca', async (rota) => {
    const r = await criarServidor({ pastaWeb: pasta }).request(rota)
    expect(r.headers.get('x-frame-options')).toBe('DENY')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    expect(r.headers.get('referrer-policy')).toBe('no-referrer')
  })

  test('/api/saude continua JSON', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/api/saude')
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true })
  })

  test('/api desconhecida e 404 JSON, nunca o index.html', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/api/nao-existe')
    expect(r.status).toBe(404)
    expect(r.headers.get('content-type')).toContain('application/json')
    expect(await r.json()).toEqual({ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } })
  })

  test('asset inexistente e 404, nao o index.html', async () => {
    const r = await criarServidor({ pastaWeb: pasta }).request('/assets/nao-existe.js')
    expect(r.status).toBe(404)
  })
})
