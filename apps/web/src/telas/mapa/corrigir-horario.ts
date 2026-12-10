import { instanteLocal } from '../tarifas/datas.js'

// Mesmo teto do servidor (estadia-conta.ts, LIMITE_CORRECAO_MS): a API é quem decide; aqui só se avisa cedo.
const LIMITE_MS = 24 * 60 * 60 * 1000

/** Hora local do motel digitada (`YYYY-MM-DDTHH:MM`) -> instante ISO, ou o aviso de campo. Nunca lê o relógio. */
export function lerNovaEntrada(p: {
  valor: string
  fuso: string
  entradaAtualIso: string
  agoraIso: string
}): { iso: string } | { erro: string } {
  const iso = instanteLocal(p.valor, p.fuso)
  if (!iso) return { erro: 'Informe a data e a hora.' }
  const novo = Date.parse(iso)
  if (novo > Date.parse(p.agoraIso)) return { erro: 'A entrada não pode ser depois de agora.' }
  if (novo < Date.parse(p.entradaAtualIso) - LIMITE_MS) return { erro: 'Só dá para antecipar a entrada em até 24 horas.' }
  if (novo === Math.floor(Date.parse(p.entradaAtualIso) / 60_000) * 60_000) return { erro: 'Este já é o horário de entrada.' }
  return { iso }
}
