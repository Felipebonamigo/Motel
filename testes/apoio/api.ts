// Arnes de teste da API de comandos: monta a app com relogio falso e envia comandos como um usuario do cenario.
import { randomUUID } from 'node:crypto'
import { criarApp, type OpcoesApp } from '../../apps/api/src/app.js'
import { sqlAdmin } from './banco.js'
import type { UsuarioTeste } from './fabrica.js'

export const INSTANTE_INICIAL = '2026-12-01T17:00:00.000Z'

export interface RelogioFalso {
  definir(iso: string): void
  avancar(minutos: number): void
  agora(): Date
}

export interface ExtraEnvio {
  id?: string
  aprovacao?: { aprovadorId: string; pin: string }
  motelId?: string
  dispositivoId?: string
}

export interface RespostaApi {
  status: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- corpo livre: cada teste confere o que interessa
  corpo: any
}

export type OpcoesApi = Omit<OpcoesApp, 'relogio'>

export function criarApi(opcoes: OpcoesApi = {}) {
  let instante = new Date(INSTANTE_INICIAL)
  const relogio: RelogioFalso = {
    definir: (iso) => {
      instante = new Date(iso)
    },
    avancar: (minutos) => {
      instante = new Date(instante.getTime() + minutos * 60_000)
    },
    agora: () => new Date(instante),
  }
  const app = criarApp({ ...opcoes, relogio: relogio.agora })
  const dispositivoPadrao = randomUUID()
  const motelDe = new Map<string, string>()

  async function motelDoUsuario(usuarioId: string): Promise<string> {
    let m = motelDe.get(usuarioId)
    if (!m) {
      const [linha] = await sqlAdmin`select motel_id from membros where usuario_id = ${usuarioId} limit 1`
      m = linha!.motel_id as string
      motelDe.set(usuarioId, m)
    }
    return m
  }

  async function enviar(
    usuario: UsuarioTeste,
    tipo: string,
    dados: unknown,
    extra: ExtraEnvio = {},
  ): Promise<RespostaApi> {
    const token = (await usuario.cliente.auth.getSession()).data.session!.access_token
    const envelope = {
      id: extra.id ?? randomUUID(),
      tipo,
      motelId: extra.motelId ?? (await motelDoUsuario(usuario.id)),
      dispositivoId: extra.dispositivoId ?? dispositivoPadrao,
      dados,
      ...(extra.aprovacao ? { aprovacao: extra.aprovacao } : {}),
    }
    // IP unico por requisicao: o limite de falhas por IP nunca atrapalha um teste
    const n = () => Math.floor(Math.random() * 250) + 1
    const r = await app.request('/api/comandos', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        'x-forwarded-for': `10.${n()}.${n()}.${n()}`,
      },
      body: JSON.stringify(envelope),
    })
    return { status: r.status, corpo: await r.json() }
  }

  return { enviar, relogio }
}
