import { ESQUEMAS_DADOS, resolverPermissao, type TipoComando } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { lerContaDaEstadia, useAjustes, useConsumos, useTabelaDaEstadia } from '../../dados/consultas.js'
import { usePrevia } from '../../dados/previa.js'
import type { Consumo, Estadia, Motel } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { agoraSincronizado } from '../../dados/relogio.js'
import { formatarDuracao, formatarHora } from '../../formato/tempo.js'
import { montarPrevia } from '../../impressao/documentos.js'
import { imprimir } from '../../impressao/imprimir.js'
import { useSessao } from '../../sessao/SessaoProvider.js'
import { rotulosDasLinhas } from '../tarifas/rotulo.js'
import { Ajuste } from './Ajuste.js'
import { CancelarEstadia } from './CancelarEstadia.js'
import { ContaDetalhada } from './ContaDetalhada.js'
import { CorrigirHorario } from './CorrigirHorario.js'
import { EstornarConsumo } from './EstornarConsumo.js'
import { derivadosDaEstadia } from './derivados.js'
import { LancarConsumo } from './LancarConsumo.js'
import { linhasDaConta, linhasDoRecibo, type LinhaDaConta } from './linhas-da-conta.js'
import { Receber, type Encerramento } from './Receber.js'
import { TrocarSuite } from './TrocarSuite.js'

function ErroDoComando({ codigo }: { codigo: string }) {
  return (
    <p role="alert" className="text-sm text-vermelho">
      {mensagemDeErro(codigo)}
    </p>
  )
}

function AlterarPessoas({ estadia, aoFechar }: { estadia: Estadia; aoFechar: () => void }) {
  const [texto, setTexto] = useState(String(estadia.pessoas))
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.alterar_pessoas')
  async function salvar() {
    const r = ESQUEMAS_DADOS['estadia.alterar_pessoas'].safeParse({
      estadiaId: estadia.id,
      pessoas: /^\d{1,2}$/.test(texto) ? Number(texto) : NaN,
    })
    if (!r.success) return setAviso('Informe de 1 a 20 pessoas.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoFechar()
  }
  return (
    <div className="grid gap-2 rounded-lg border border-border p-3">
      <Label htmlFor="alterar-pessoas">Pessoas</Label>
      <Input
        id="alterar-pessoas"
        inputMode="numeric"
        value={texto}
        onChange={(e) => {
          limpar()
          setAviso(null)
          setTexto(e.target.value)
        }}
      />
      {(aviso ?? erro) && (
        <p role="alert" className="text-sm text-vermelho">
          {aviso ?? mensagemDeErro(erro!.codigo)}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
          Cancelar
        </Button>
        <BotaoComando type="button" className="min-h-11" enviando={enviando} onClick={() => void salvar()}>
          Salvar pessoas
        </BotaoComando>
      </div>
    </div>
  )
}

/** Botão de um comando que só leva o id da estadia (`estadia.solicitar_conta`, `estadia.prorrogar`). */
function AcaoDaEstadia({ tipo, estadiaId, children }: { tipo: Extract<TipoComando, 'estadia.solicitar_conta' | 'estadia.prorrogar'>; estadiaId: string; children: string }) {
  const { enviar, enviando, erro } = useComando(tipo)
  return (
    <>
      <BotaoComando type="button" variant="outline" className="min-h-11" enviando={enviando} onClick={() => void enviar({ estadiaId })}>
        {children}
      </BotaoComando>
      {erro && <ErroDoComando codigo={erro.codigo} />}
    </>
  )
}

type Modo = 'consumo' | 'pessoas' | 'receber' | 'ajuste' | 'horario' | 'troca' | 'cancelar' | 'estornar' | null

/**
 * Painel da estadia aberta (05 §3, `ocupada` e `conta_solicitada`): resumo, conta item a item e ações.
 * A conta pedida é a mesma prévia, congelada pelo motor; ainda aceita consumo.
 */
export function PainelOcupada({
  estadia,
  suiteNome,
  motel,
  agora,
  turnoAberto,
  aoEncerrar,
  aoSair,
}: {
  estadia: Estadia
  suiteNome: string
  motel: Motel
  agora: Date
  turnoAberto: boolean
  /** `linhas`: a conta como estava ao encerrar (a estadia some da lista depois; o recibo precisa dela). */
  aoEncerrar: (r: Encerramento, linhas: LinhaDaConta[]) => void
  /** A estadia saiu desta suíte (troca ou cancelamento): o painel dela não tem mais o que mostrar. */
  aoSair: () => void
}) {
  const papel = useSessao().papel
  const motelId = useSessao().motel?.id ?? null
  const [modo, setModo] = useState<Modo>(null)
  const [paraEstornar, setParaEstornar] = useState<Consumo | null>(null)
  const previa = usePrevia(estadia, agora)
  const tabela = useTabelaDaEstadia(estadia.tabelaPrecoId).data?.[0]?.conteudo
  const consumos = useConsumos(estadia.id).data
  const ajustes = useAjustes(estadia.id).data

  if (!previa || !tabela || !consumos || !ajustes) return <p className="text-muted-foreground">Calculando…</p>
  if ('erro' in previa) return <p role="alert">{previa.erro}</p>

  const pode = (tipo: TipoComando) => papel !== null && resolverPermissao(tipo, papel, {}) === 'direto'
  // ações que a recepção faz com o PIN de um gerente (a aprovação é pedida pelo envio)
  const podeOuComAprovacao = (tipo: TipoComando) => papel !== null && resolverPermissao(tipo, papel, {}) !== 'negado'
  const consumosAtivos = consumos.filter((c) => c.estornadoEm === null)
  const rotulos = rotulosDasLinhas(tabela.linhas, tabela.categorias)
  const d = derivadosDaEstadia(estadia, previa.calculo, agora, motel.congelamentoMin)
  const contaPedida = d.contaHaMin !== null
  const fechar = () => setModo(null)
  // Encerrada a estadia, consumos e ajustes não mudam mais: o recibo usa a releitura, não o que a tela tinha.
  async function concluirEncerramento(r: Encerramento) {
    const conta = motelId ? await lerContaDaEstadia(motelId, estadia.id) : null
    aoEncerrar(
      r,
      linhasDoRecibo({
        itens: r.itens,
        rotulos,
        consumos: conta?.consumos ?? null,
        ajustes: conta?.ajustes ?? null,
        totalCentavos: r.totalCentavos,
      }),
    )
  }
  const linhasAtuais = linhasDaConta({ itens: previa.calculo.itens, rotulos, consumos, ajustes })

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Entrada</dt>
        <dd>{formatarHora(estadia.entradaEm, motel.fuso)}</dd>
        <dt className="text-muted-foreground">Decorrido</dt>
        <dd>{formatarDuracao(d.decorridoMin)}</dd>
        <dt className="text-muted-foreground">Linha</dt>
        <dd>{rotulos.get(previa.calculo.linhaFinalId) ?? 'Hospedagem'}</dd>
        <dt className="text-muted-foreground">Pessoas</dt>
        <dd>{estadia.pessoas}</dd>
        {contaPedida && (
          <>
            <dt className="text-muted-foreground">Conta pedida</dt>
            <dd>há {d.contaHaMin} min</dd>
            <dt className="text-muted-foreground">Congelamento</dt>
            <dd>
              {d.congelamentoEstourado
                ? 'estourado: a conta não está mais congelada'
                : `restam ${motel.congelamentoMin - d.contaHaMin!} min de ${motel.congelamentoMin}`}
            </dd>
          </>
        )}
      </dl>
      <ContaDetalhada previa={previa} tabela={tabela} consumos={consumos} ajustes={ajustes} />

      {modo === 'consumo' && <LancarConsumo estadiaId={estadia.id} aoFechar={fechar} />}
      {modo === 'pessoas' && <AlterarPessoas estadia={estadia} aoFechar={fechar} />}
      {modo === 'ajuste' && <Ajuste estadiaId={estadia.id} aoFechar={fechar} />}
      {modo === 'horario' && <CorrigirHorario estadia={estadia} motel={motel} agora={agora} aoFechar={fechar} />}
      {modo === 'troca' && <TrocarSuite estadia={estadia} motel={motel} aoFechar={fechar} aoTrocar={aoSair} />}
      {modo === 'estornar' && paraEstornar && <EstornarConsumo consumo={paraEstornar} aoFechar={fechar} />}
      {modo === 'cancelar' && (
        <CancelarEstadia
          estadiaId={estadia.id}
          suiteNome={suiteNome}
          temConsumo={consumosAtivos.length > 0}
          aoFechar={fechar}
          aoCancelar={aoSair}
        />
      )}
      {modo === 'receber' && (
        <Receber
          estadiaId={estadia.id}
          totalVistoCentavos={previa.totais.totalCentavos}
          aoVoltar={fechar}
          aoEncerrar={(r) => void concluirEncerramento(r)}
        />
      )}
      {modo === null && (
        <div className="flex flex-wrap gap-2">
          {pode('estadia.lancar_consumo') && (
            <Button type="button" className="min-h-11" onClick={() => setModo('consumo')}>
              Lançar consumo
            </Button>
          )}
          {!contaPedida && pode('estadia.alterar_pessoas') && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setModo('pessoas')}>
              Alterar pessoas
            </Button>
          )}
          {!contaPedida && pode('estadia.solicitar_conta') && (
            <AcaoDaEstadia tipo="estadia.solicitar_conta" estadiaId={estadia.id}>
              Pedir conta
            </AcaoDaEstadia>
          )}
          {contaPedida && (
            <>
              {pode('estadia.encerrar') && (
                <Button type="button" className="min-h-11" disabled={!turnoAberto} onClick={() => setModo('receber')}>
                  Receber e encerrar
                </Button>
              )}
              {pode('estadia.prorrogar') && (
                <AcaoDaEstadia tipo="estadia.prorrogar" estadiaId={estadia.id}>
                  Prorrogar
                </AcaoDaEstadia>
              )}
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  imprimir(
                    montarPrevia({
                      motel,
                      suiteNome,
                      agora: agoraSincronizado(),
                      linhas: linhasAtuais,
                      totalCentavos: previa.totais.totalCentavos,
                    }),
                  )
                }
              >
                Imprimir prévia
              </Button>
            </>
          )}
        </div>
      )}
      {modo === null && consumosAtivos.length > 0 && podeOuComAprovacao('estadia.estornar_consumo') && (
        <ul aria-label="Consumos lançados" className="flex flex-col gap-1 border-t border-border pt-3">
          {consumosAtivos.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span>
                {c.descricao} × {c.quantidade} <span className="tabular-nums text-muted-foreground">({formatarCentavos(c.totalCentavos)})</span>
              </span>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                aria-label={`Estornar ${c.descricao} × ${c.quantidade}`}
                onClick={() => {
                  setParaEstornar(c)
                  setModo('estornar')
                }}
              >
                Estornar
              </Button>
            </li>
          ))}
        </ul>
      )}
      {modo === null && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {podeOuComAprovacao('estadia.ajustar') && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setModo('ajuste')}>
              Desconto ou acréscimo
            </Button>
          )}
          {podeOuComAprovacao('estadia.trocar_suite') && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setModo('troca')}>
              Trocar suíte
            </Button>
          )}
          {podeOuComAprovacao('estadia.corrigir_entrada') && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setModo('horario')}>
              Corrigir horário
            </Button>
          )}
          {podeOuComAprovacao('estadia.cancelar') && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setModo('cancelar')}>
              Cancelar estadia
            </Button>
          )}
        </div>
      )}
      {modo === null && contaPedida && !turnoAberto && pode('estadia.encerrar') && (
        <p role="status" className="text-sm text-muted-foreground">
          Abra o caixa para receber e encerrar.
        </p>
      )}
    </div>
  )
}
