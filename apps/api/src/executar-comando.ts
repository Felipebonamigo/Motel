// Unico caminho de escrita da API (docs/especificacao/04-comandos-e-api.md §2).
import { randomUUID } from 'node:crypto'
import {
  ESQUEMAS_DADOS,
  EnvelopeComando,
  ErroNegocio,
  ErroPermissao,
  resolverPermissao,
  type Papel,
} from '@gestor/contratos'
import { ErroTarifa } from '@gestor/motor-tarifas'
import { verificarAprovacao } from './aprovacao.js'
import { autenticar } from './autenticar.js'
import { comTenant, registrarAcesso, type Sql } from './banco.js'
import { manipuladores as manipuladoresPadrao, type Contexto, type Manipulador } from './manipuladores/index.js'

export interface Resposta {
  status: 200 | 400 | 401 | 403 | 409 | 500
  corpo: object
}

export interface Meta {
  ip?: string
  porta?: number
  /** Instante do comando, capturado uma vez pelo relogio da app. */
  agora: Date
  /** So para teste: substitui ou acrescenta manipuladores por tipo. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada manipulador recebe os dados do schema do seu tipo
  manipuladores?: Partial<Record<string, Manipulador<any>>>
}

// Indice unico violado -> codigo de negocio (§2). So estes tres sao regra de negocio; o resto e ERRO_INTERNO.
const CODIGO_POR_INDICE_UNICO: Record<string, string> = {
  estadias_uma_aberta_por_suite: 'SUITE_OCUPADA',
  turnos_um_aberto_por_operador: 'TURNO_JA_ABERTO',
  tabelas_preco_uma_publicada: 'TABELA_INVALIDA',
}

function erro(status: Resposta['status'], codigo: string, extra: object = {}): Resposta {
  return { status, corpo: { ok: false, erro: { codigo, ...extra } } }
}

// Desvio controlado para sair de dentro da transacao com uma resposta pronta.
class Resposta409ou403 extends Error {
  readonly resposta: Resposta
  constructor(resposta: Resposta) {
    super('resposta')
    this.resposta = resposta
  }
}

export async function executarComando(envelopeBruto: unknown, token: string | undefined, meta: Meta): Promise<Resposta> {
  let motelId: string | null = null
  let usuarioId: string | null = null
  const resposta = await executar()
  await registrarAcesso({
    motelId,
    usuarioId,
    ip: meta.ip,
    porta: meta.porta,
    metodo: 'POST',
    rota: '/api/comandos',
    status: resposta.status,
  })
  return resposta

  async function executar(): Promise<Resposta> {
    // 1. Envelope e dados (sem banco)
    const env = EnvelopeComando.safeParse(envelopeBruto)
    if (!env.success) return erro(400, 'ENTRADA_INVALIDA', { detalhes: env.error.issues })
    const envelope = env.data
    const esquema = ESQUEMAS_DADOS[envelope.tipo]
    const manipulador = (meta.manipuladores ?? {})[envelope.tipo] ?? manipuladoresPadrao[envelope.tipo]
    const dados = esquema.safeParse(envelope.dados)
    if (!dados.success) return erro(400, 'ENTRADA_INVALIDA', { detalhes: dados.error.issues })
    motelId = envelope.motelId

    // 2. Autenticacao
    usuarioId = await autenticar(token)
    if (!usuarioId) return erro(401, 'NAO_AUTENTICADO')
    const ator = usuarioId

    try {
      // 2.1 Aprovacao por PIN (§4): conferida sempre que presente, em transacao propria que termina antes
      // da do comando, para a contagem de tentativas ficar gravada mesmo com o comando recusado.
      let aprovadorId: string | null = null
      if (envelope.aprovacao) {
        const v = await verificarAprovacao(envelope.motelId, ator, envelope.aprovacao, meta.agora, envelope.id)
        if (!v.ok) return erro(403, v.codigo)
        aprovadorId = v.aprovadorId
      }

      // 3. Uma transacao com o motel fixado
      const resultado = await comTenant(envelope.motelId, ator, async (tx) => {
        // 3.1 Papel: quem nao e membro ativo nao recebe nem resultado antigo
        const [membro] = await tx`select papel from membros
          where usuario_id = ${ator} and motel_id = ${envelope.motelId} and ativo`
        if (!membro) throw new Resposta409ou403(erro(403, 'SEM_PERMISSAO'))
        const papel = membro.papel as Papel

        // 3.2 Idempotencia
        const [anterior] = await tx`select tipo, ator_id, resultado from comandos where id = ${envelope.id}`
        if (anterior) {
          if (anterior.ator_id === ator && anterior.tipo === envelope.tipo) return anterior.resultado as object
          throw new Resposta409ou403(erro(409, 'ID_REUTILIZADO'))
        }

        // 3.3 Permissao
        const decisao = resolverPermissao(envelope.tipo, papel, dados.data)
        if (decisao === 'negado') throw new ErroPermissao('SEM_PERMISSAO')
        if (decisao === 'aprovacao' && aprovadorId === null) throw new ErroPermissao('APROVACAO_NECESSARIA')

        // 3.4 Manipulador
        const ctx = criarContexto(tx, {
          motelId: envelope.motelId,
          usuarioId: ator,
          papel,
          aprovadorId,
          dispositivoId: envelope.dispositivoId,
          comandoId: envelope.id,
          agora: meta.agora,
        })
        const saida = await manipulador(ctx, dados.data)

        // 3.5 Registro para idempotencia
        await tx`insert into comandos (id, motel_id, tipo, ator_id, resultado)
          values (${envelope.id}, ${envelope.motelId}, ${envelope.tipo}, ${ator}, ${tx.json(saida as never)})`
        return saida
      })
      return { status: 200, corpo: { ok: true, resultado } }
    } catch (e) {
      if (e instanceof Resposta409ou403) return e.resposta
      if (e instanceof ErroPermissao) return erro(403, e.codigo)
      if (e instanceof ErroNegocio) return erro(409, e.codigo, e.detalhes === undefined ? {} : { detalhes: e.detalhes })
      if (e instanceof ErroTarifa) return erro(409, e.codigo)
      const indice = (e as { code?: string; constraint_name?: string } | null)?.constraint_name
      if ((e as { code?: string } | null)?.code === '23505' && indice && Object.hasOwn(CODIGO_POR_INDICE_UNICO, indice)) {
        return erro(409, CODIGO_POR_INDICE_UNICO[indice]!)
      }
      // Chave primaria violada = id gerado pelo cliente ja existe: id de comando usado em outro motel (a RLS
      // esconde a linha da busca de idempotencia), corrida entre dois envios iguais, ou id de entidade
      // (estadia, pagamento, limpeza...) reenviado com outro comando ou ja usado em outro motel. Tudo e
      // desfeito e a resposta nao revela de qual motel o id e. `perfis` usa o id do Auth, nunca do cliente.
      if (violouChavePrimaria(e)) return erro(409, 'ID_REUTILIZADO')
      const id = randomUUID()
      console.error(`ERRO_INTERNO ${id}`, e)
      return erro(500, 'ERRO_INTERNO', { id })
    }
  }
}

function criarContexto(
  tx: Sql,
  base: Omit<Contexto, 'tx' | 'registrarEvento' | 'exigirAprovacao'>,
): Contexto {
  return {
    ...base,
    tx,
    async registrarEvento(e) {
      await tx`insert into eventos
        (motel_id, tipo, entidade_tipo, entidade_id, suite_id, ator_id, aprovador_id, dispositivo_id, comando_id, payload, ocorrido_em)
        values (${base.motelId}, ${e.tipo}, ${e.entidadeTipo}, ${e.entidadeId}, ${e.suiteId ?? null}, ${base.usuarioId},
                ${base.aprovadorId}, ${base.dispositivoId}, ${base.comandoId}, ${tx.json((e.payload ?? {}) as never)}, ${base.agora})`
    },
    exigirAprovacao() {
      if ((base.papel === 'recepcao' || base.papel === 'camareira') && base.aprovadorId === null) {
        throw new ErroPermissao('APROVACAO_NECESSARIA')
      }
    },
  }
}

function violouChavePrimaria(e: unknown): boolean {
  const pg = e as { code?: string; constraint_name?: string } | null
  const nome = pg?.constraint_name
  return pg?.code === '23505' && typeof nome === 'string' && nome.endsWith('_pkey') && nome !== 'perfis_pkey'
}
