import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import { NOMES_DOS_DIAS, repetirFaixa, faixaDeJanela, type Faixa } from './faixas.js'
import { estadoDeLinha, linhaDeEstado, type EstadoLinha, type LinhaDaTabela } from './formulario-linha.js'

interface Props {
  titulo: string
  linha: LinhaDaTabela
  /** Outras linhas da mesma categoria, para "vira a linha X". */
  destinosDeConversao: ReadonlyArray<{ id: string; rotulo: string }>
  aoAplicar: (linha: LinhaDaTabela) => void
  aoFechar: () => void
}

const SELECT = 'h-11 rounded-lg border border-input bg-transparent px-2.5 text-base'
const DINHEIRO =
  'grid gap-1.5 [&_input]:h-11 [&_input]:rounded-lg [&_input]:border [&_input]:border-input [&_input]:px-2.5 [&_input]:text-base'
const FAIXA_NOVA: Faixa = { deDia: 1, deHora: '22:00', ateDia: 2, ateHora: '04:00' }

function Dias({ valor, aoMudar, rotulo }: { valor: number; aoMudar: (n: number) => void; rotulo: string }) {
  return (
    <select aria-label={rotulo} className={SELECT} value={valor} onChange={(e) => aoMudar(Number(e.target.value))}>
      {NOMES_DOS_DIAS.map((nome, i) => (
        <option key={nome} value={i}>
          {nome}
        </option>
      ))}
    </select>
  )
}

/** Formulário da linha em linguagem do dono (05-telas-e-fluxos.md §6). Só altera o rascunho local: quem grava é "Salvar rascunho". */
export function FormularioLinha({ titulo, linha, destinosDeConversao, aoAplicar, aoFechar }: Props) {
  const base = useId()
  const [e, setE] = useState<EstadoLinha>(() => estadoDeLinha(linha))
  const [invalidos, setInvalidos] = useState<ReadonlySet<keyof EstadoLinha>>(new Set())
  const [repetirDias, setRepetirDias] = useState<number[]>([])
  const [repetirDe, setRepetirDe] = useState('22:00')
  const [repetirAte, setRepetirAte] = useState('04:00')
  const mudar = (parcial: Partial<EstadoLinha>) => setE((atual) => ({ ...atual, ...parcial }))
  const ruim = (c: keyof EstadoLinha) =>
    invalidos.has(c) ? <p className="text-sm text-vermelho">Confira este campo.</p> : null

  function mudarFaixa(i: number, parcial: Partial<Faixa>) {
    mudar({ faixas: e.faixas.map((f, k) => (k === i ? { ...f, ...parcial } : f)) })
  }

  function gerarFaixas() {
    if (repetirDias.length === 0) return
    const novas = repetirFaixa([...repetirDias].sort(), repetirDe, repetirAte)
      .map(faixaDeJanela)
      .filter((f): f is Faixa => f !== 'semana_inteira')
    mudar({ faixas: [...e.faixas, ...novas], semanaInteira: false })
    setRepetirDias([])
  }

  function aplicar(ev: React.FormEvent) {
    ev.preventDefault()
    const r = linhaDeEstado(linha, e)
    if ('invalidos' in r) {
      setInvalidos(r.invalidos)
      return
    }
    aoAplicar(r.linha)
  }

  const num = (campo: keyof EstadoLinha, rotulo: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`${base}-${campo}`}>{rotulo}</Label>
      <Input
        id={`${base}-${campo}`}
        className="h-11"
        inputMode="numeric"
        aria-invalid={invalidos.has(campo)}
        value={String(e[campo])}
        onChange={(ev) => mudar({ [campo]: ev.target.value })}
      />
      {ruim(campo)}
    </div>
  )

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form noValidate className="grid gap-4" onSubmit={aplicar}>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>As mudanças só valem depois de "Salvar rascunho".</DialogDescription>
          </DialogHeader>

          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-modalidade`}>Modalidade</Label>
            <select
              id={`${base}-modalidade`}
              className={SELECT}
              value={e.modalidade}
              onChange={(ev) => mudar({ modalidade: ev.target.value as EstadoLinha['modalidade'] })}
            >
              <option value="periodo">Período (por horas)</option>
              <option value="pernoite">Pernoite</option>
              <option value="diaria">Diária</option>
            </select>
          </div>

          <fieldset className="grid gap-2">
            <legend className="font-medium">Vale para entradas em</legend>
            <div className="flex items-center gap-2">
              <input
                id={`${base}-semana`}
                type="checkbox"
                className="size-5"
                checked={e.semanaInteira}
                onChange={(ev) => mudar({ semanaInteira: ev.target.checked })}
              />
              <Label htmlFor={`${base}-semana`}>A semana inteira</Label>
            </div>
            {!e.semanaInteira && (
              <div className="grid gap-3">
                {e.faixas.map((f, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
                    <span>de</span>
                    <Dias rotulo={`Faixa ${i + 1}: de (dia)`} valor={f.deDia} aoMudar={(n) => mudarFaixa(i, { deDia: n })} />
                    <input
                      type="time"
                      aria-label={`Faixa ${i + 1}: de (hora)`}
                      className={SELECT}
                      value={f.deHora}
                      onChange={(ev) => mudarFaixa(i, { deHora: ev.target.value })}
                    />
                    <span>até</span>
                    <Dias rotulo={`Faixa ${i + 1}: até (dia)`} valor={f.ateDia} aoMudar={(n) => mudarFaixa(i, { ateDia: n })} />
                    <input
                      type="time"
                      aria-label={`Faixa ${i + 1}: até (hora)`}
                      className={SELECT}
                      value={f.ateHora}
                      onChange={(ev) => mudarFaixa(i, { ateHora: ev.target.value })}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => mudar({ faixas: e.faixas.filter((_, k) => k !== i) })}
                    >
                      Remover faixa {i + 1}
                    </Button>
                  </div>
                ))}
                {ruim('faixas')}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 justify-self-start"
                  onClick={() => mudar({ faixas: [...e.faixas, { ...FAIXA_NOVA }] })}
                >
                  Adicionar faixa
                </Button>
                <fieldset className="grid gap-2 rounded-lg border border-border p-2">
                  <legend className="px-1 text-sm">Repetir em vários dias</legend>
                  <div className="flex flex-wrap gap-3">
                    {NOMES_DOS_DIAS.map((nome, dia) => (
                      <label key={nome} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={repetirDias.includes(dia)}
                          onChange={(ev) =>
                            setRepetirDias(ev.target.checked ? [...repetirDias, dia] : repetirDias.filter((d) => d !== dia))
                          }
                        />
                        {nome}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>das</span>
                    <input type="time" aria-label="Repetir: das" className={SELECT} value={repetirDe} onChange={(ev) => setRepetirDe(ev.target.value)} />
                    <span>às</span>
                    <input type="time" aria-label="Repetir: às" className={SELECT} value={repetirAte} onChange={(ev) => setRepetirAte(ev.target.value)} />
                    <Button type="button" variant="outline" className="min-h-11" onClick={gerarFaixas}>
                      Gerar faixas
                    </Button>
                  </div>
                </fieldset>
              </div>
            )}
          </fieldset>

          <div className={DINHEIRO}>
            <CampoDinheiro rotulo="Preço" valor={e.precoCentavos} aoMudar={(n) => mudar({ precoCentavos: n })} />
          </div>

          <fieldset className="grid gap-2">
            <legend className="font-medium">Término</legend>
            <select
              aria-label="Como termina"
              className={SELECT}
              value={e.termino}
              onChange={(ev) => mudar({ termino: ev.target.value as EstadoLinha['termino'] })}
            >
              <option value="duracao">Dura um tempo</option>
              <option value="hora_limite">Saída até uma hora</option>
            </select>
            {e.termino === 'duracao' ? (
              <div className="grid grid-cols-2 gap-2">
                {num('duracaoH', 'Dura (horas)')}
                {num('duracaoMin', 'Mais (minutos)')}
              </div>
            ) : (
              <div className="grid gap-1.5">
                <Label htmlFor={`${base}-saida`}>Saída até</Label>
                <input
                  id={`${base}-saida`}
                  type="time"
                  className={SELECT}
                  value={e.saidaAte}
                  onChange={(ev) => mudar({ saidaAte: ev.target.value })}
                />
                {ruim('saidaAte')}
              </div>
            )}
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="font-medium">Excedente</legend>
            <select
              aria-label="Tipo de excedente"
              className={SELECT}
              value={e.excedenteTipo}
              onChange={(ev) => mudar({ excedenteTipo: ev.target.value as EstadoLinha['excedenteTipo'] })}
            >
              <option value="fixo">Valor fixo por fração</option>
              <option value="percentual">Percentual do preço por fração</option>
            </select>
            {e.excedenteTipo === 'fixo' ? (
              <div className={DINHEIRO}>
                <CampoDinheiro
                  rotulo="Valor do excedente"
                  valor={e.excedenteCentavos}
                  aoMudar={(n) => mudar({ excedenteCentavos: n })}
                />
              </div>
            ) : (
              num('excedentePercentual', 'Percentual do excedente (%)')
            )}
            <div className="grid grid-cols-2 gap-2">
              {num('fracaoMin', 'Fração (minutos)')}
              {num('toleranciaMin', 'Tolerância (minutos)')}
            </div>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="font-medium">Conversão</legend>
            <div className="flex items-center gap-2">
              <input
                id={`${base}-converte`}
                type="checkbox"
                className="size-5"
                checked={e.converte}
                disabled={destinosDeConversao.length === 0}
                onChange={(ev) => mudar({ converte: ev.target.checked })}
              />
              <Label htmlFor={`${base}-converte`}>Vira outra linha depois de um tempo</Label>
            </div>
            {e.converte && (
              <div className="grid gap-2">
                <div className="grid grid-cols-2 gap-2">
                  {num('conversaoH', 'A partir de (horas)')}
                  {num('conversaoMin', 'e (minutos)')}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${base}-destino`}>Vira a linha</Label>
                  <select
                    id={`${base}-destino`}
                    className={SELECT}
                    aria-invalid={invalidos.has('conversaoLinhaId')}
                    value={e.conversaoLinhaId}
                    onChange={(ev) => mudar({ conversaoLinhaId: ev.target.value })}
                  >
                    <option value="">Escolha…</option>
                    {destinosDeConversao.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.rotulo}
                      </option>
                    ))}
                  </select>
                  {ruim('conversaoLinhaId')}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id={`${base}-teto`}
                    type="checkbox"
                    className="size-5"
                    checked={e.conversaoTeto}
                    onChange={(ev) => mudar({ conversaoTeto: ev.target.checked })}
                  />
                  <Label htmlFor={`${base}-teto`}>Nunca cobrar mais que essa linha</Label>
                </div>
              </div>
            )}
          </fieldset>

          <div className="flex items-center gap-2">
            <input
              id={`${base}-auto`}
              type="checkbox"
              className="size-5"
              checked={e.baseAutomatica}
              onChange={(ev) => mudar({ baseAutomatica: ev.target.checked })}
            />
            <Label htmlFor={`${base}-auto`}>Usar no modo automático</Label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" className="min-h-11">
              Aplicar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
