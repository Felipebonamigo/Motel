import { randomUUID } from 'node:crypto'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../apoio/api.js'
import { criarCenario, type Cenario } from '../apoio/cenario.js'
import type { UsuarioTeste } from '../apoio/fabrica.js'

const api = criarApi()
const ESPERA_MS = 5000

interface Recebida {
  event?: string
  type?: string
  payload?: Record<string, unknown>
}

// Assina `motel:<motelId>` privado como `usuario`. Resolve com o estado final da assinatura.
async function assinar(usuario: UsuarioTeste, motelId: string, recebidas: Recebida[]) {
  const cliente: SupabaseClient = usuario.cliente
  const token = (await cliente.auth.getSession()).data.session!.access_token
  await cliente.realtime.setAuth(token)
  const canal: RealtimeChannel = cliente
    .channel(`motel:${motelId}`, { config: { private: true } })
    .on('broadcast', { event: 'mudou' }, (m) => recebidas.push(m as Recebida))
  const estado = await new Promise<string>((resolve) => {
    const limite = setTimeout(() => resolve('TIMED_OUT_LOCAL'), ESPERA_MS)
    canal.subscribe((s) => {
      if (s === 'SUBSCRIBED' || s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
        clearTimeout(limite)
        resolve(s)
      }
    })
  })
  return { canal, estado }
}

async function esperar(cond: () => boolean, ms: number) {
  const fim = Date.now() + ms
  while (!cond() && Date.now() < fim) await new Promise((r) => setTimeout(r, 100))
}

describe('tempo real: canal privado do motel', () => {
  let a: Cenario
  let b: Cenario
  const canais: { cliente: SupabaseClient; canal: RealtimeChannel }[] = []

  beforeAll(async () => {
    a = await criarCenario()
    b = await criarCenario()
    api.relogio.definir(INSTANTE_INICIAL)
    expect((await api.enviar(a.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
  })

  afterAll(async () => {
    for (const { cliente, canal } of canais) await cliente.removeChannel(canal)
    for (const u of [a.recepcao, b.recepcao]) {
      await u.cliente.removeAllChannels()
      u.cliente.realtime.disconnect()
    }
  })

  test('(a) recepcao de A recebe aviso sem dados ao abrir estadia', async () => {
    const recebidas: Recebida[] = []
    const { canal, estado } = await assinar(a.recepcao, a.motel.id, recebidas)
    canais.push({ cliente: a.recepcao.cliente, canal })
    expect(estado).toBe('SUBSCRIBED')

    // Sonda de prontidao: no Realtime local a replicacao de realtime.messages sobe de forma preguicosa e
    // mensagens enviadas antes disso se perdem. Provoca mudancas inocuas (suite L1) ate o canal entregar uma.
    for (let i = 0; i < 20 && recebidas.length === 0; i++) {
      await sqlAdmin`update suites set nome = nome where id = ${a.suites.L1}`
      await esperar(() => recebidas.length > 0, 500)
    }
    expect(recebidas.length, 'canal nunca ficou pronto').toBeGreaterThan(0)
    await new Promise((r) => setTimeout(r, 1000)) // deixa chegarem as sondas em voo
    recebidas.length = 0

    const r = await api.enviar(a.recepcao, 'estadia.abrir', {
      id: randomUUID(),
      suiteId: a.suites.S1,
      linhaId: 'std-2h-semana',
      pessoas: 2,
      tipoChegada: 'carro',
      maioridadeConferida: true,
    })
    expect(r.status).toBe(200)

    await esperar(() => recebidas.length > 0, ESPERA_MS)
    expect(recebidas.length).toBeGreaterThan(0)
    // a sonda de prontidao so toca `suites`: o aviso de estadia.abrir tem de ter chegado (tabela 'estadias')
    expect(recebidas.some((m) => m.payload?.tabela === 'estadias')).toBe(true)
    for (const m of recebidas) {
      expect(m.event).toBe('mudou')
      // `tabela` e o unico dado; `id` (se vier) e o id da propria mensagem de broadcast, nao de linha do motel
      expect(Object.keys(m.payload ?? {}).filter((k) => k !== 'id')).toEqual(['tabela'])
      expect(['suites', 'estadias']).toContain(m.payload!.tabela)
    }
  })

  test('(b) usuario de B nao assina nem recebe em motel:<A>', async () => {
    const recebidas: Recebida[] = []
    const { canal, estado } = await assinar(b.recepcao, a.motel.id, recebidas)
    canais.push({ cliente: b.recepcao.cliente, canal })

    // dispara mudanca em A (outra suite) enquanto B tenta ouvir
    const r = await api.enviar(a.recepcao, 'estadia.abrir', {
      id: randomUUID(),
      suiteId: a.suites.S2,
      linhaId: 'std-2h-semana',
      pessoas: 2,
      tipoChegada: 'carro',
      maioridadeConferida: true,
    })
    expect(r.status).toBe(200)
    await esperar(() => recebidas.length > 0, ESPERA_MS)

    expect(recebidas).toEqual([])
    // Estado observado no Realtime local: a autorizacao negada nao responde ao join, entao o cliente
    // esgota o limite (TIMED_OUT_LOCAL); CHANNEL_ERROR/TIMED_OUT sao as outras formas de recusa. O controle
    // positivo e o teste (a): o mesmo caminho com o usuario do motel chega a SUBSCRIBED.
    expect(['CHANNEL_ERROR', 'TIMED_OUT', 'TIMED_OUT_LOCAL']).toContain(estado)
  })
})
