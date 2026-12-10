import { PAPEIS, resolverPermissao, type Papel } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { FormularioCadastro, type Campo } from '../../componentes/FormularioCadastro.js'
import { useMembros } from '../../dados/consultas.js'
import type { Membro } from '../../dados/tipos.js'
import { useSessao } from '../../sessao/SessaoProvider.js'

const ROTULO_PAPEL: Record<Papel, string> = {
  dono: 'Dono',
  gerente: 'Gerente',
  recepcao: 'Recepção',
  camareira: 'Camareira',
}

/** Gerente não cria nem mexe em dono/gerente (04-comandos-e-api.md §3.1). */
const gerenteMexe = (alvo: Papel) => alvo !== 'dono' && alvo !== 'gerente'

/** Equipe: lista, novo membro e ativar/desativar (05-telas-e-fluxos.md §1, `/cadastros/equipe`). */
export function Equipe() {
  const { usuario, papel } = useSessao()
  const membros = useMembros()
  const alterar = useComando('membro.alterar')
  const [criando, setCriando] = useState<string | null>(null)

  if (membros.isPending) return <Carregando />
  if (membros.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler a equipe."
        aoTentar={() => void membros.refetch()}
      />
    )
  }

  const papeisCriaveis = PAPEIS.filter(
    (p) => papel !== null && resolverPermissao('membro.criar', papel, { papel: p }) !== 'negado',
  )
  const campos: Campo[] = [
    { nome: 'nome', rotulo: 'Nome', tipo: 'texto' },
    { nome: 'login', rotulo: 'Login', tipo: 'texto' },
    { nome: 'senhaInicial', rotulo: 'Senha inicial', tipo: 'senha' },
    {
      nome: 'papel',
      rotulo: 'Papel',
      tipo: 'selecao',
      opcoes: papeisCriaveis.map((p) => ({ valor: p, rotulo: ROTULO_PAPEL[p] })),
    },
  ]

  const lista = membros.data
  const podeMexer = (m: Membro) =>
    m.usuarioId !== usuario?.id && (papel === 'dono' || (papel === 'gerente' && gerenteMexe(m.papel)))

  async function mudarAtivo(m: Membro) {
    alterar.limpar()
    await alterar.enviar({ membroId: m.id, ativo: !m.ativo })
  }

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Equipe</h1>
        <Button type="button" className="min-h-11" onClick={() => setCriando(crypto.randomUUID())}>
          Novo membro
        </Button>
      </div>

      {alterar.erro && (
        <p role="alert" className="text-sm text-vermelho">
          {mensagemDeErro(alterar.erro.codigo)}
        </p>
      )}

      {lista.length === 0 && <Vazio texto="Nenhum membro cadastrado." />}

      <ul className="flex flex-col gap-2">
        {lista.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
          >
            <span className="flex flex-wrap items-center gap-3">
              <span>{m.nome}</span>
              <span className="text-sm text-muted-foreground">{ROTULO_PAPEL[m.papel]}</span>
              {m.temPin && <span className="text-sm text-muted-foreground">PIN definido</span>}
              {!m.ativo && <span className="text-sm text-muted-foreground">Inativo</span>}
            </span>
            {podeMexer(m) && (
              <BotaoComando
                type="button"
                variant="outline"
                className="min-h-11"
                enviando={alterar.enviando}
                onClick={() => void mudarAtivo(m)}
              >
                {m.ativo ? 'Desativar' : 'Reativar'}
                <span className="sr-only"> {m.nome}</span>
              </BotaoComando>
            )}
          </li>
        ))}
      </ul>

      {criando && (
        <FormularioCadastro
          key={criando}
          titulo="Novo membro"
          comando="membro.criar"
          campos={campos}
          inicial={{}}
          aoFechar={() => setCriando(null)}
        />
      )}
    </section>
  )
}
