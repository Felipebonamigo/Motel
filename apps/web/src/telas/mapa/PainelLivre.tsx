import { ESQUEMAS_DADOS, montarTabela } from '@gestor/contratos'
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { Carregando, ErroDeLeitura } from '../../componentes/EstadosDeTela.js'
import { useTabelaPublicada } from '../../dados/consultas.js'
import type { Motel, Suite } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { formatarHora } from '../../formato/tempo.js'
import { rotulosDasLinhas } from '../tarifas/rotulo.js'
import { Bloquear } from './Bloquear.js'
import { linhaAutomatica, linhasDisponiveis } from './linhas-disponiveis.js'

const CHEGADAS = [
  ['carro', 'Carro'],
  ['moto', 'Moto'],
  ['pedestre', 'A pé'],
  ['app', 'Aplicativo'],
] as const
type Chegada = (typeof CHEGADAS)[number][0]

const AUTOMATICO = 'automatico'

function EntradaDaSuite({ suite, motel, agora, aoRegistrar }: { suite: Suite; motel: Motel; agora: Date; aoRegistrar: () => void }) {
  const [estadiaId] = useState(() => crypto.randomUUID())
  const ids = useId()
  const tabela = useTabelaPublicada()
  const [escolha, setEscolha] = useState<string | null>(null)
  const [pessoas, setPessoas] = useState('2')
  const [chegada, setChegada] = useState<Chegada>('carro')
  const [maioridade, setMaioridade] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.abrir')
  const conteudo = tabela.data?.[0]?.conteudo
  const agoraIso = agora.toISOString()

  const opcoes = useMemo(() => {
    if (!conteudo) return null
    const t = montarTabela(conteudo, motel)
    const rotulos = rotulosDasLinhas(conteudo.linhas, conteudo.categorias)
    const contratadas =
      motel.modoCobranca === 'automatico'
        ? []
        : linhasDisponiveis(t, suite.categoriaId, agoraIso).map(({ linha, fimPrevisto }) => ({
            valor: linha.id,
            titulo: rotulos.get(linha.id) ?? linha.id,
            preco: linha.precoCentavos,
            fim: fimPrevisto,
          }))
    const auto = motel.modoCobranca === 'contratado' ? null : linhaAutomatica(t, suite.categoriaId, agoraIso)
    return { contratadas, auto, rotulos }
  }, [conteudo, motel, suite.categoriaId, agoraIso])

  if (tabela.isError) return <ErroDeLeitura texto="Não foi possível ler a tabela de preços." aoTentar={() => void tabela.refetch()} />
  if (tabela.isPending) return <Carregando />
  if (!conteudo || !opcoes) return <p role="alert">{mensagemDeErro('SEM_TABELA_PUBLICADA')}</p>

  const { contratadas, auto, rotulos } = opcoes
  const autoOk = auto && !('erro' in auto) ? auto : null
  const valores = [...contratadas.map((o) => o.valor), ...(autoOk ? [AUTOMATICO] : [])]
  const escolhida = escolha && valores.includes(escolha) ? escolha : valores.length === 1 ? valores[0]! : null
  const semOpcao = valores.length === 0

  async function registrar() {
    const r = ESQUEMAS_DADOS['estadia.abrir'].safeParse({
      id: estadiaId,
      suiteId: suite.id,
      linhaId: escolhida === AUTOMATICO ? null : escolhida,
      pessoas: Number(pessoas),
      tipoChegada: chegada,
      maioridadeConferida: maioridade,
    })
    if (!r.success) return setAviso('Informe de 1 a 20 pessoas.')
    setAviso(null)
    const resposta = await enviar(r.data)
    if (resposta !== undefined) aoRegistrar()
  }

  const mudou = () => {
    limpar()
    setAviso(null)
  }
  const falta = motel.exigirMaioridade && !maioridade
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void registrar()
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-medium">Tarifa</legend>
        {contratadas.map((o) => (
          <label key={o.valor} className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3">
            <input
              type="radio"
              name={`${ids}-tarifa`}
              checked={escolhida === o.valor}
              onChange={() => {
                mudou()
                setEscolha(o.valor)
              }}
            />
            <span className="flex flex-1 flex-wrap justify-between gap-x-3">
              <span>{o.titulo}</span>
              <span className="tabular-nums text-muted-foreground">
                {formatarCentavos(o.preco)} · saída até {formatarHora(o.fim, motel.fuso)}
              </span>
            </span>
          </label>
        ))}
        {autoOk && (
          <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3">
            <input
              type="radio"
              name={`${ids}-tarifa`}
              checked={escolhida === AUTOMATICO}
              onChange={() => {
                mudou()
                setEscolha(AUTOMATICO)
              }}
            />
            <span className="flex flex-1 flex-wrap justify-between gap-x-3">
              <span>Automático</span>
              <span className="text-muted-foreground">
                {rotulos.get(autoOk.linha.id)} · {formatarCentavos(autoOk.linha.precoCentavos)} · saída até{' '}
                {formatarHora(autoOk.fimPrevisto, motel.fuso)}
              </span>
            </span>
          </label>
        )}
        {semOpcao && (
          <p role="alert" className="text-sm text-vermelho">
            {auto && 'erro' in auto ? mensagemDeErro(auto.erro) : 'Nenhuma tarifa disponível neste horário.'}
          </p>
        )}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${ids}-pessoas`}>Pessoas</Label>
          <Input
            id={`${ids}-pessoas`}
            inputMode="numeric"
            value={pessoas}
            onChange={(e) => {
              mudou()
              setPessoas(e.target.value)
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${ids}-chegada`}>Chegada</Label>
          <select
            id={`${ids}-chegada`}
            className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm"
            value={chegada}
            onChange={(e) => setChegada(e.target.value as Chegada)}
          >
            {CHEGADAS.map(([v, t]) => (
              <option key={v} value={v} className="text-black">
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={maioridade}
          onChange={(e) => {
            mudou()
            setMaioridade(e.target.checked)
          }}
        />
        Maioridade conferida em documento
      </label>
      {(aviso ?? erro) && (
        <p role="alert" className="text-sm text-vermelho">
          {aviso ?? mensagemDeErro(erro!.codigo)}
        </p>
      )}
      <BotaoComando type="submit" className="min-h-11" enviando={enviando} disabled={escolhida === null || falta}>
        Registrar entrada
      </BotaoComando>
    </form>
  )
}

/** Painel da suíte livre (05 §3): entrada e bloqueio. Montado só enquanto o painel está aberto (o id da estadia nasce com ele). */
export function PainelLivre({
  suite,
  motel,
  agora,
  turnoAberto,
  podeAbrir,
  aoRegistrar,
}: {
  suite: Suite
  motel: Motel
  agora: Date
  turnoAberto: boolean
  podeAbrir: boolean
  aoRegistrar: () => void
}) {
  if (!podeAbrir) return <p className="text-muted-foreground">Sem ações para o seu papel.</p>
  return (
    <div className="flex flex-col gap-4">
      {turnoAberto ? (
        <EntradaDaSuite suite={suite} motel={motel} agora={agora} aoRegistrar={aoRegistrar} />
      ) : (
        <p>
          Abra o caixa para registrar entradas.{' '}
          <Link to="/caixa" className="underline">
            Abrir caixa
          </Link>
        </p>
      )}
      <Bloquear suiteId={suite.id} />
    </div>
  )
}
