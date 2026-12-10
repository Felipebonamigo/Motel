import { ErroNegocio, ErroPermissao, type DadosDe } from '@gestor/contratos'
import { apagarUsuarioAuth, criarUsuarioAuth } from '../auth-admin.js'
import { lerAmbiente } from '../ambiente.js'
import type { Manipulador } from './contexto.js'

export interface DepsAuth {
  criarUsuarioAuth: (email: string, senha: string) => Promise<string>
  apagarUsuarioAuth: (id: string) => Promise<void>
}

const PADRAO: DepsAuth = { criarUsuarioAuth, apagarUsuarioAuth }

/** Fabrica para o teste de compensacao injetar o Auth; o padrao e o Auth real. */
export function criarManipuladorMembroCriar(deps: DepsAuth = PADRAO): Manipulador<DadosDe<'membro.criar'>> {
  return async (ctx, dados) => {
    const { tx } = ctx
    const [motel] = await tx`select slug from moteis where id = ${ctx.motelId}`
    if (!motel) throw new ErroNegocio('NAO_ENCONTRADO')
    const email = dados.login.includes('@')
      ? dados.login
      : `${dados.login}.${motel.slug as string}@login.${lerAmbiente().DOMINIO_APP}`

    // Auth primeiro: a unicidade do login e a do proprio Auth (LOGIN_DUPLICADO antes de qualquer insert)
    const usuarioId = await deps.criarUsuarioAuth(email, dados.senhaInicial)
    try {
      // membros antes de perfis: a politica de perfis exige membro do usuario no motel atual
      const [membro] = await tx`insert into membros (motel_id, usuario_id, papel, criado_em)
        values (${ctx.motelId}, ${usuarioId}, ${dados.papel}, ${ctx.agora.toISOString()}) returning id`
      await tx`insert into perfis (usuario_id, nome, criado_em)
        values (${usuarioId}, ${dados.nome}, ${ctx.agora.toISOString()})`
      await ctx.registrarEvento({
        tipo: 'membro.criado',
        entidadeTipo: 'membro',
        entidadeId: membro!.id as string,
        payload: { papel: dados.papel },
      })
      return { membroId: membro!.id as string, usuarioId, email }
    } catch (e) {
      // compensacao: o usuario do Auth nao pode ficar orfao; a transacao do banco desfaz o resto
      try {
        await deps.apagarUsuarioAuth(usuarioId)
      } catch (e2) {
        // o erro original nao pode ser mascarado; o id orfao fica no log para limpeza manual
        console.error('COMPENSACAO_AUTH_FALHOU', usuarioId, e2)
      }
      throw e
    }
  }
}

export const criarMembro = criarManipuladorMembroCriar()

const PAPEIS_ALTOS = ['dono', 'gerente']

export const alterarMembro: Manipulador<DadosDe<'membro.alterar'>> = async (ctx, dados) => {
  const { tx } = ctx
  // trava todos os donos ativos: duas desativacoes simultaneas nao deixam o motel sem dono
  await tx`select id from membros where motel_id = ${ctx.motelId} and papel = 'dono' and ativo order by id for update`
  const [alvo] = await tx`select id, papel, ativo from membros where id = ${dados.membroId} and motel_id = ${ctx.motelId} for update`
  if (!alvo) throw new ErroNegocio('NAO_ENCONTRADO')

  if (ctx.papel === 'gerente') {
    if (PAPEIS_ALTOS.includes(alvo.papel as string)) throw new ErroPermissao('SEM_PERMISSAO')
    if (dados.papel !== undefined && PAPEIS_ALTOS.includes(dados.papel)) throw new ErroPermissao('SEM_PERMISSAO')
  }

  const papel = dados.papel ?? (alvo.papel as string)
  const ativo = dados.ativo ?? (alvo.ativo as boolean)
  if (alvo.papel === 'dono' && alvo.ativo && (papel !== 'dono' || !ativo)) {
    const [{ n }] = (await tx`select count(*)::int as n from membros
      where motel_id = ${ctx.motelId} and papel = 'dono' and ativo and id <> ${alvo.id}`) as [{ n: number }]
    if (n === 0) throw new ErroNegocio('ULTIMO_DONO')
  }

  const anterior: Record<string, unknown> = {}
  const novo: Record<string, unknown> = {}
  if (dados.papel !== undefined && dados.papel !== alvo.papel) {
    anterior.papel = alvo.papel
    novo.papel = dados.papel
  }
  if (dados.ativo !== undefined && dados.ativo !== alvo.ativo) {
    anterior.ativo = alvo.ativo
    novo.ativo = dados.ativo
  }
  await tx`update membros set papel = ${papel}, ativo = ${ativo} where id = ${alvo.id}`
  await ctx.registrarEvento({
    tipo: 'membro.alterado',
    entidadeTipo: 'membro',
    entidadeId: alvo.id as string,
    payload: { anterior, novo },
  })
  return { membroId: alvo.id as string }
}

export const definirPin: Manipulador<DadosDe<'membro.definir_pin'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [membro] = await tx`update membros
    set pin_hash = extensions.crypt(${dados.pin}, extensions.gen_salt('bf', 10)), pin_tentativas = 0, pin_bloqueado_ate = null
    where motel_id = ${ctx.motelId} and usuario_id = ${ctx.usuarioId} and ativo
    returning id`
  if (!membro) throw new ErroNegocio('NAO_ENCONTRADO')
  await ctx.registrarEvento({
    tipo: 'membro.pin_definido',
    entidadeTipo: 'membro',
    entidadeId: membro.id as string,
  })
  return { membroId: membro.id as string }
}
