import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState, type FormEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../comandos/BotaoComando.js'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useComando } from '../comandos/useComando.js'
import { Carregando, ErroDeLeitura } from '../componentes/EstadosDeTela.js'
import { useMotel } from '../dados/consultas.js'
import type { ModoCobranca, Motel } from '../dados/tipos.js'

const MODOS: ReadonlyArray<{ valor: ModoCobranca; rotulo: string }> = [
  { valor: 'contratado', rotulo: 'Contratado' },
  { valor: 'automatico', rotulo: 'Automático' },
  { valor: 'ambos', rotulo: 'Ambos' },
]

const FUSOS = Intl.supportedValuesOf('timeZone')

/** Dados e parâmetros do motel (05-telas-e-fluxos.md §1, `/configuracoes`, só dono). */
export function Configuracoes() {
  const motel = useMotel()
  if (motel.isPending) return <Carregando />
  if (motel.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler as configurações."
        aoTentar={() => void motel.refetch()}
      />
    )
  }
  return <Formulario motel={motel.data} />
}

function Formulario({ motel }: { motel: Motel }) {
  const [nome, setNome] = useState(motel.nome)
  const [fuso, setFuso] = useState(motel.fuso)
  const [modo, setModo] = useState<string>(motel.modoCobranca)
  const [congelamento, setCongelamento] = useState(String(motel.congelamentoMin))
  const [maioridade, setMaioridade] = useState(motel.exigirMaioridade)
  const [cego, setCego] = useState(motel.fechamentoCego)
  const [aviso, setAviso] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const { enviar, enviando, erro, limpar } = useComando('motel.configurar')

  function mudar<T>(setar: (v: T) => void, valor: T) {
    limpar()
    setAviso(null)
    setSalvo(false)
    setar(valor)
  }

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    setSalvo(false)
    const texto = congelamento.trim()
    const r = ESQUEMAS_DADOS['motel.configurar'].safeParse({
      nome: nome.trim(),
      fuso,
      modoCobranca: modo,
      congelamentoMin: /^\d+$/.test(texto) ? Number(texto) : Number.NaN,
      exigirMaioridade: maioridade,
      fechamentoCego: cego,
    })
    if (!r.success) {
      setAviso('Confira os campos. A tolerância vai de 0 a 120 minutos.')
      return
    }
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) setSalvo(true)
  }

  const fusos = FUSOS.includes(fuso) ? FUSOS : [fuso, ...FUSOS]

  return (
    <section className="mx-auto flex max-w-lg flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Configurações</h1>
      <form noValidate className="grid gap-4" onSubmit={(e) => void aoEnviar(e)}>
        <div className="grid gap-1.5">
          <Label htmlFor="cfg-nome">Nome do motel</Label>
          <Input id="cfg-nome" className="h-11" value={nome} onChange={(e) => mudar(setNome, e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="cfg-fuso">Fuso horário</Label>
          <select
            id="cfg-fuso"
            className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-base"
            value={fuso}
            onChange={(e) => mudar(setFuso, e.target.value)}
          >
            {fusos.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="cfg-modo">Modo de cobrança</Label>
          <select
            id="cfg-modo"
            className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-base"
            value={modo}
            onChange={(e) => mudar(setModo, e.target.value)}
          >
            {MODOS.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="cfg-congelamento">Tolerância de congelamento (min)</Label>
          <Input
            id="cfg-congelamento"
            inputMode="numeric"
            className="h-11"
            value={congelamento}
            onChange={(e) => mudar(setCongelamento, e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            id="cfg-maioridade"
            type="checkbox"
            className="size-5"
            checked={maioridade}
            onChange={(e) => mudar(setMaioridade, e.target.checked)}
          />
          <Label htmlFor="cfg-maioridade">Exigir conferência de maioridade</Label>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="cfg-cego"
            type="checkbox"
            className="size-5"
            checked={cego}
            onChange={(e) => mudar(setCego, e.target.checked)}
          />
          <Label htmlFor="cfg-cego">Fechamento cego</Label>
        </div>
        {(aviso ?? erro) && (
          <p role="alert" className="text-sm text-vermelho">
            {aviso ?? mensagemDeErro(erro!.codigo)}
          </p>
        )}
        {salvo && <p role="status">Configurações salvas.</p>}
        <BotaoComando type="submit" enviando={enviando} className="min-h-11">
          Salvar
        </BotaoComando>
      </form>
    </section>
  )
}
