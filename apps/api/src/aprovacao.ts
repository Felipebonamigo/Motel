// Aprovacao por PIN (docs/especificacao/04-comandos-e-api.md §4).
// Roda numa transacao `comTenant` PROPRIA, que termina antes da transacao do comando: a contagem de
// tentativas e o evento `aprovacao.pin_incorreto` ficam gravados mesmo quando o comando e recusado.
import { comTenant } from './banco.js'

export type ResultadoAprovacao =
  | { ok: true; aprovadorId: string }
  | { ok: false; codigo: 'SEM_PERMISSAO' | 'PIN_INVALIDO' | 'PIN_BLOQUEADO' }

const MAXIMO_TENTATIVAS = 5
const BLOQUEIO_MS = 15 * 60_000

export async function verificarAprovacao(
  motelId: string,
  usuarioId: string,
  aprovacao: { aprovadorId: string; pin: string },
  agora: Date,
  comandoId: string,
): Promise<ResultadoAprovacao> {
  return comTenant(motelId, usuarioId, async (tx): Promise<ResultadoAprovacao> => {
    // Quem nao e membro ativo do motel nao consome tentativa de ninguem.
    const [ator] = await tx`select 1 as ok from membros where usuario_id = ${usuarioId} and motel_id = ${motelId} and ativo`
    if (!ator) return { ok: false, codigo: 'SEM_PERMISSAO' }

    // `for update`: duas conferencias simultaneas nao perdem incrementos da contagem.
    const [aprovador] = await tx`select id, pin_bloqueado_ate, pin_tentativas
      from membros
      where usuario_id = ${aprovacao.aprovadorId} and motel_id = ${motelId}
        and ativo and papel in ('dono', 'gerente') and pin_hash is not null
      for update`
    if (!aprovador) return { ok: false, codigo: 'PIN_INVALIDO' }

    const bloqueadoAte = aprovador.pin_bloqueado_ate as Date | null
    if (bloqueadoAte && bloqueadoAte.getTime() > agora.getTime()) return { ok: false, codigo: 'PIN_BLOQUEADO' }

    // O hash nunca sai do Postgres; `extensions.` escrito porque app_servidor nao o tem no search_path.
    const [conferido] = await tx`select (pin_hash = extensions.crypt(${aprovacao.pin}, pin_hash)) as certo
      from membros where id = ${aprovador.id as string}`
    if (conferido!.certo === true) {
      await tx`update membros set pin_tentativas = 0 where id = ${aprovador.id as string}`
      return { ok: true, aprovadorId: aprovacao.aprovadorId }
    }

    const tentativas = (aprovador.pin_tentativas as number) + 1
    if (tentativas >= MAXIMO_TENTATIVAS) {
      await tx`update membros set pin_tentativas = 0,
        pin_bloqueado_ate = ${new Date(agora.getTime() + BLOQUEIO_MS).toISOString()}
        where id = ${aprovador.id as string}`
    } else {
      await tx`update membros set pin_tentativas = ${tentativas} where id = ${aprovador.id as string}`
    }
    await tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, payload, ocorrido_em)
      values (${motelId}, 'aprovacao.pin_incorreto', 'membro', ${aprovador.id as string}, ${usuarioId}, ${comandoId},
              ${tx.json({})}, ${agora.toISOString()})`
    return { ok: false, codigo: 'PIN_INVALIDO' }
  })
}
