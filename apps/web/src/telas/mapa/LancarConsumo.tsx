import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { useProdutos } from '../../dados/consultas.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import {
  agruparPorGrupo,
  definirQuantidade,
  filtrarProdutos,
  lancarEmSequencia,
  somarAoCarrinho,
  type ItemDoCarrinho,
} from './consumo.js'

const AVISO_INCERTO =
  'Pode já ter entrado. Confira a conta antes de lançar de novo; para repetir igual, use Confirmar consumo, ou remova o item.'

const AVISO_REMOVIDO = 'Um item removido pode já ter entrado na conta. Confira a conta antes de lançar de novo.'

function CampoQuantidade({
  rotulo,
  valor,
  aoMudar,
  travado = false,
}: {
  rotulo: string
  valor: number
  aoMudar: (q: number) => void
  travado?: boolean
}) {
  const [texto, setTexto] = useState(String(valor))
  useEffect(() => setTexto(String(valor)), [valor])
  return (
    <Input
      aria-label={rotulo}
      disabled={travado}
      inputMode="numeric"
      className="h-11 w-16 text-center"
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value)
        if (/^\d{1,2}$/.test(e.target.value)) aoMudar(Number(e.target.value))
      }}
      onBlur={() => setTexto(String(valor))}
    />
  )
}

/** "Lançar consumo" (05 §3.2): busca + grade por grupo, toque soma 1, confirma tudo (um comando por item). */
export function LancarConsumo({
  estadiaId,
  aoFechar,
  semPreco = false,
}: {
  estadiaId: string
  aoFechar: () => void
  /** Camareira não vê dinheiro (05 §4): a grade mostra só o nome. */
  semPreco?: boolean
}) {
  const produtos = useProdutos()
  const [busca, setBusca] = useState('')
  const [carrinho, setCarrinho] = useState<ItemDoCarrinho[]>([])
  const [parcial, setParcial] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [lancando, setLancando] = useState(false)
  // Item que caiu em FALHA_DE_REDE: o servidor pode ter gravado. Só reenvia igual (mesmo id) ou sai do carrinho.
  const [incertoId, setIncertoId] = useState<string | null>(null)
  const [travados, setTravados] = useState<ReadonlySet<string>>(new Set())
  // Removeu um item incerto: o aviso fica ate fechar, porque o servidor pode ter gravado.
  const [removeuIncerto, setRemoveuIncerto] = useState(false)
  const trava = useRef(false)
  const { enviar, erro, limpar } = useComando('estadia.lancar_consumo')

  useEffect(() => {
    if (incertoId && erro?.codigo === 'FALHA_DE_REDE') setTravados((t) => new Set(t).add(incertoId))
  }, [incertoId, erro])

  if (produtos.isError) return <ErroDeLeitura texto="Não foi possível ler os produtos." aoTentar={() => void produtos.refetch()} />
  if (produtos.isPending) return <Carregando />
  const lista = produtos.data
  const porId = new Map(lista.map((p) => [p.id, p]))
  const grupos = agruparPorGrupo(filtrarProdutos(lista, busca))

  const incerto = carrinho.some((i) => travados.has(i.id))
  const mudou = () => {
    limpar()
    setParcial(null)
    setAviso(null)
  }

  async function confirmar() {
    if (trava.current || carrinho.length === 0) return
    const dados = carrinho.map((i) => ({ id: i.id, estadiaId, produtoId: i.produtoId, quantidade: i.quantidade }))
    if (!dados.every((d) => ESQUEMAS_DADOS['estadia.lancar_consumo'].safeParse(d).success)) {
      return setAviso('Confira as quantidades (de 1 a 99).')
    }
    trava.current = true
    setLancando(true)
    mudou()
    const nome = (i: ItemDoCarrinho) => `${i.quantidade} × ${porId.get(i.produtoId)?.nome ?? 'produto'}`
    try {
      const r = await lancarEmSequencia(carrinho, async (i) => {
        const resposta = await enviar({ id: i.id, estadiaId, produtoId: i.produtoId, quantidade: i.quantidade })
        return resposta !== undefined
      })
      if (!r.falhou) return aoFechar()
      // o que entrou sai do carrinho: reenviar só o que falta (o id de cada linha não muda)
      setCarrinho(r.faltam)
      setIncertoId(r.falhou.id)
      setParcial(
        `${r.entraram.length > 0 ? `Entraram: ${r.entraram.map(nome).join(', ')}. ` : 'Nada entrou. '}Não entrou: ${nome(r.falhou)}.`,
      )
    } finally {
      trava.current = false
      setLancando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="grid gap-1.5">
        <Label htmlFor="busca-produto">Buscar produto</Label>
        <Input id="busca-produto" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" />
      </div>
      {lista.length === 0 ? (
        <Vazio texto="Nenhum produto cadastrado." />
      ) : grupos.length === 0 ? (
        <p className="text-muted-foreground">Nenhum produto encontrado.</p>
      ) : (
        grupos.map((g) => (
          <section key={g.grupo} aria-label={g.grupo} className="grid gap-1.5">
            <h3 className="text-sm font-medium capitalize text-muted-foreground">{g.grupo}</h3>
            <div className="grid grid-cols-2 gap-2">
              {g.produtos.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 flex-col items-start gap-0 whitespace-normal py-2 text-left"
                  onClick={() => {
                    mudou()
                    setCarrinho((c) => somarAoCarrinho(c, p.id, () => crypto.randomUUID()))
                  }}
                >
                  <span>{p.nome}</span>
                  {!semPreco && (
                    <span className="text-xs font-normal tabular-nums text-muted-foreground">{formatarCentavos(p.precoCentavos)}</span>
                  )}
                </Button>
              ))}
            </div>
          </section>
        ))
      )}
      {carrinho.length > 0 && (
        <ul aria-label="Consumo a lançar" className="flex flex-col gap-2 border-t border-border pt-3">
          {carrinho.map((i) => {
            const nome = porId.get(i.produtoId)?.nome ?? 'Produto'
            return (
              <li key={i.id} className="flex items-center justify-between gap-2">
                <span>{nome}</span>
                <span className="flex items-center gap-2">
                  <CampoQuantidade
                    rotulo={`Quantidade de ${nome}`}
                    valor={i.quantidade}
                    travado={travados.has(i.id)}
                    aoMudar={(q) => {
                      mudou()
                      setCarrinho((c) => definirQuantidade(c, i.id, q))
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    aria-label={`Remover ${nome}`}
                    onClick={() => {
                      mudou()
                      if (travados.has(i.id)) setRemoveuIncerto(true)
                      setCarrinho((c) => definirQuantidade(c, i.id, 0))
                    }}
                  >
                    Remover
                  </Button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {(parcial || aviso || erro || incerto || removeuIncerto) && (
        <p role="alert" className="text-sm text-vermelho">
          {[
            parcial,
            aviso,
            erro && mensagemDeErro(erro.codigo),
            incerto && AVISO_INCERTO,
            removeuIncerto && AVISO_REMOVIDO,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
          Cancelar
        </Button>
        <BotaoComando type="button" className="min-h-11" enviando={lancando} disabled={carrinho.length === 0} onClick={() => void confirmar()}>
          Confirmar consumo
        </BotaoComando>
      </div>
    </div>
  )
}
