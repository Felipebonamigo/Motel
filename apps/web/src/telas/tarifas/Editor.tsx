import type { ConteudoTabela } from '@gestor/contratos'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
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
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import {
  useCategorias,
  useMotel,
  useTabelaPublicada,
  useTabelaRascunho,
} from '../../dados/consultas.js'
import type { TabelaPreco } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { formatarDataHora } from '../../formato/tempo.js'
import { NOMES_DOS_DIAS, textoDaJanela } from './faixas.js'
import { FormularioData, type DataEspecial } from './FormularioData.js'
import { FormularioLinha } from './FormularioLinha.js'
import { Problemas } from './Problemas.js'
import { Publicar } from './Publicar.js'
import { Simulador } from './Simulador.js'
import { problemasDaTabela } from './texto-problemas.js'
import { LINHA_NOVA } from './formulario-linha.js'
import {
  incluirLinha,
  novoIdDeLinha,
  novoRascunhoDe,
  removerLinha,
  trocarLinha,
  type LinhaDaTabela,
} from './rascunho.js'
import { rotuloDaLinha, rotulosDasLinhas } from './rotulo.js'
import { avisosDoConteudo, lerInteiro } from './validacao.js'

type Categoria = ConteudoTabela['categorias'][number]
const AVISO_SAIR = 'Há alterações não salvas. Sair mesmo assim?'
const SELECT = 'h-11 rounded-lg border border-input bg-transparent px-2.5 text-base'
const DINHEIRO =
  'grid gap-1.5 [&_input]:h-11 [&_input]:rounded-lg [&_input]:border [&_input]:border-input [&_input]:px-2.5 [&_input]:text-base'

/** Editor da tabela de tarifas (05-telas-e-fluxos.md §6, `/cadastros/tarifas`). Problemas, simulador e publicar: T10. */
export function Editor() {
  const rascunho = useTabelaRascunho()
  const publicada = useTabelaPublicada()
  const motel = useMotel()
  const categorias = useCategorias()
  const criar = useComando('tabela.salvar_rascunho')
  const [avisosCriar, setAvisosCriar] = useState<string[]>([])

  const consultas = [rascunho, publicada, motel, categorias]
  if (consultas.some((c) => c.isPending)) return <Carregando />
  const falha = consultas.find((c) => c.isError)
  if (falha || !motel.data || !rascunho.data || !publicada.data || !categorias.data) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler a tabela de tarifas."
        aoTentar={() => consultas.forEach((c) => void c.refetch())}
      />
    )
  }

  const atual = rascunho.data[0]
  if (atual)
    return (
      <EditorDoRascunho
        key={atual.id}
        rascunho={atual}
        motel={{ fuso: motel.data.fuso, congelamentoMin: motel.data.congelamentoMin }}
      />
    )

  const vigente = publicada.data[0]
  const ativas = categorias.data.filter((c) => c.ativa)
  const conteudoInicial: ConteudoTabela = vigente
    ? novoRascunhoDe(vigente.conteudo)
    : {
        datasEspeciais: [],
        linhas: [],
        categorias: ativas.map((c) => ({
          id: c.id,
          nome: c.nome,
          pessoasIncluidas: 2,
          pessoaExtra: { tipo: 'fixo', valorCentavos: 0 },
        })),
      }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Tarifas</h1>
      {vigente ? (
        <>
          <p>
            Tabela publicada: versão {vigente.versao}. Para mudar preços, crie um rascunho a partir
            dela.
          </p>
          <TabelaSomenteLeitura tabela={vigente} />
        </>
      ) : (
        <Vazio texto="Nenhuma tabela publicada ainda." />
      )}
      {!vigente && ativas.length === 0 ? (
        <Vazio texto="Cadastre ao menos uma categoria de suíte antes de criar a tabela." />
      ) : (
        <div className="flex flex-col items-start gap-2">
          <BotaoComando
            type="button"
            className="min-h-11"
            enviando={criar.enviando}
            onClick={() => {
              const avisos = avisosDoConteudo(conteudoInicial)
              setAvisosCriar(avisos)
              if (avisos.length === 0) void criar.enviar({ conteudo: conteudoInicial })
            }}
          >
            {vigente ? 'Editar tabela' : 'Criar tabela'}
          </BotaoComando>
          <Avisos
            avisos={avisosCriar}
            titulo="A tabela publicada está num formato antigo e não pode ser copiada. Avise o suporte."
          />
          {criar.erro && (
            <p role="alert" className="text-sm text-vermelho">
              {mensagemDeErro(criar.erro.codigo)}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function TabelaSomenteLeitura({ tabela }: { tabela: TabelaPreco }) {
  const { categorias, linhas } = tabela.conteudo
  const rotulos = rotulosDasLinhas(linhas, categorias)
  return (
    <div className="flex flex-col gap-3">
      {categorias.map((c) => (
        <div key={c.id} className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">{c.nome}</h2>
          <ul className="flex flex-col gap-1">
            {linhas
              .filter((l) => l.categoriaId === c.id)
              .map((l) => (
                <li key={l.id} className="flex gap-3">
                  <span>{rotulos.get(l.id)}</span>
                  <span>{formatarCentavos(l.precoCentavos)}</span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function EditorDoRascunho({
  rascunho,
  motel,
}: {
  rascunho: TabelaPreco
  motel: { fuso: string; congelamentoMin: number }
}) {
  const fuso = motel.fuso
  const [conteudo, setConteudo] = useState<ConteudoTabela>(() => novoRascunhoDe(rascunho.conteudo))
  const [salvo, setSalvo] = useState(() => JSON.stringify(rascunho.conteudo))
  const [avisos, setAvisos] = useState<string[]>([])
  const [camposRuins, setCamposRuins] = useState<ReadonlySet<string>>(new Set())
  const validar = useCallback((id: string, valido: boolean) => {
    setCamposRuins((atual) => {
      if (atual.has(id) === !valido) return atual
      const novo = new Set(atual)
      if (valido) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }, [])
  const sujo = JSON.stringify(conteudo) !== salvo
  const gravar = useComando('tabela.salvar_rascunho')
  const [linhaAberta, setLinhaAberta] = useState<{
    linha: LinhaDaTabela
    nova: boolean
    chave: string
  } | null>(null)
  const [dataAberta, setDataAberta] = useState<{ indice: number | null; chave: string } | null>(
    null,
  )
  const [removendo, setRemovendo] = useState<LinhaDaTabela | null>(null)

  // aviso ao sair com alteracoes nao salvas: recarregar/fechar (beforeunload) e links internos (BrowserRouter nao tem useBlocker)
  useEffect(() => {
    if (!sujo) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    const clique = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/"]')
      if (a && !window.confirm(AVISO_SAIR)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', antes)
    document.addEventListener('click', clique, true)
    return () => {
      window.removeEventListener('beforeunload', antes)
      document.removeEventListener('click', clique, true)
    }
  }, [sujo])

  const rotulos = rotulosDasLinhas(conteudo.linhas, conteudo.categorias)
  const problemas = useMemo(() => problemasDaTabela(conteudo, motel), [conteudo, motel])
  const bloqueioDePublicar = sujo
    ? 'Salve o rascunho antes de publicar.'
    : problemas.some((p) => p.severidade === 'erro')
      ? 'Corrija os erros em Problemas para publicar.'
      : null

  async function salvar() {
    const avisos = avisosDoConteudo(conteudo)
    setAvisos(avisos)
    if (avisos.length > 0) return
    const r = await gravar.enviar({ id: rascunho.id, conteudo })
    if (r !== undefined) setSalvo(JSON.stringify(conteudo))
  }

  const mudarCategoria = (id: string, parcial: Partial<Categoria>) =>
    setConteudo((c) => ({
      ...c,
      categorias: c.categorias.map((k) => (k.id === id ? { ...k, ...parcial } : k)),
    }))

  function aplicarLinha(linha: LinhaDaTabela, nova: boolean) {
    setConteudo((c) => {
      if (!nova) return trocarLinha(c, linha.id, linha)
      const id = novoIdDeLinha(c, rotuloDaLinha(linha, c.categorias, c.linhas))
      return incluirLinha(c, { ...linha, id })
    })
    setLinhaAberta(null)
  }

  function aplicarData(data: DataEspecial) {
    const i = dataAberta?.indice ?? null
    setConteudo((c) => ({
      ...c,
      datasEspeciais:
        i === null
          ? [...c.datasEspeciais, data]
          : c.datasEspeciais.map((d, k) => (k === i ? data : d)),
    }))
    setDataAberta(null)
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Tarifas</h1>
          <p className="text-muted-foreground">
            Rascunho, não publicado (versão {rascunho.versao})
          </p>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-3">
          <div className="flex flex-col items-end gap-1">
            <BotaoComando
              type="button"
              className="min-h-11"
              enviando={gravar.enviando}
              disabled={!sujo || camposRuins.size > 0}
              onClick={() => void salvar()}
            >
              Salvar rascunho
            </BotaoComando>
            {camposRuins.size > 0 && (
              <p role="status" className="text-sm text-vermelho">
                Corrija os campos marcados para salvar.
              </p>
            )}
            {sujo && (
              <p role="status" className="text-sm text-muted-foreground">
                Alterações não salvas
              </p>
            )}
            <Avisos avisos={avisos} />
            {gravar.erro && (
              <p role="alert" className="text-sm text-vermelho">
                {mensagemDeErro(gravar.erro.codigo)}
              </p>
            )}
          </div>
          <Publicar
            rascunhoId={rascunho.id}
            versao={rascunho.versao}
            bloqueio={bloqueioDePublicar}
          />
        </div>
      </div>

      <Problemas problemas={problemas} />
      <Simulador conteudo={conteudo} motel={motel} />

      {conteudo.categorias.length === 0 && <Vazio texto="A tabela não tem categorias." />}

      {conteudo.categorias.map((cat) => (
        <CategoriaBloco
          key={cat.id}
          categoria={cat}
          linhas={conteudo.linhas.filter((l) => l.categoriaId === cat.id)}
          rotulos={rotulos}
          aoMudar={(p) => mudarCategoria(cat.id, p)}
          aoEditar={(linha) => setLinhaAberta({ linha, nova: false, chave: crypto.randomUUID() })}
          aoRemover={setRemovendo}
          aoValidar={validar}
          aoNova={() =>
            setLinhaAberta({ linha: LINHA_NOVA(cat.id), nova: true, chave: crypto.randomUUID() })
          }
        />
      ))}

      <section aria-labelledby="titulo-datas" className="flex flex-col gap-2">
        <h2 id="titulo-datas" className="text-lg font-medium">
          Datas especiais
        </h2>
        {conteudo.datasEspeciais.length === 0 && <Vazio texto="Nenhuma data especial." />}
        <ul className="flex flex-col gap-2">
          {conteudo.datasEspeciais.map((d, i) => (
            <li
              key={`${d.nome}-${i}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
            >
              <span>
                <strong>{d.nome}</strong>: de {formatarDataHora(d.inicio, fuso)} até{' '}
                {formatarDataHora(d.fim, fuso)}, cobra como {NOMES_DOS_DIAS[d.tratarComoDiaSemana]}
              </span>
              <span className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setDataAberta({ indice: i, chave: crypto.randomUUID() })}
                >
                  Editar<span className="sr-only"> data especial {d.nome}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() =>
                    setConteudo((c) => ({
                      ...c,
                      datasEspeciais: c.datasEspeciais.filter((_, k) => k !== i),
                    }))
                  }
                >
                  Remover<span className="sr-only"> data especial {d.nome}</span>
                </Button>
              </span>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 self-start"
          onClick={() => setDataAberta({ indice: null, chave: crypto.randomUUID() })}
        >
          Nova data especial
        </Button>
      </section>

      {linhaAberta && (
        <FormularioLinha
          key={linhaAberta.chave}
          titulo={
            linhaAberta.nova
              ? 'Nova linha'
              : `Editar ${rotulos.get(linhaAberta.linha.id) ?? 'linha'}`
          }
          linha={linhaAberta.linha}
          destinosDeConversao={conteudo.linhas
            .filter(
              (l) =>
                l.categoriaId === linhaAberta.linha.categoriaId && l.id !== linhaAberta.linha.id,
            )
            .map((l) => ({ id: l.id, rotulo: rotulos.get(l.id) ?? l.id }))}
          aoAplicar={(l) => aplicarLinha(l, linhaAberta.nova)}
          aoFechar={() => setLinhaAberta(null)}
        />
      )}
      {dataAberta && (
        <FormularioData
          key={dataAberta.chave}
          titulo={dataAberta.indice === null ? 'Nova data especial' : 'Editar data especial'}
          inicial={
            dataAberta.indice === null ? null : (conteudo.datasEspeciais[dataAberta.indice] ?? null)
          }
          fuso={fuso}
          aoAplicar={aplicarData}
          aoFechar={() => setDataAberta(null)}
        />
      )}
      {removendo && (
        <Dialog open onOpenChange={(aberto) => !aberto && setRemovendo(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remover {rotulos.get(removendo.id)}?</DialogTitle>
              <DialogDescription>
                A linha sai só do rascunho; a tabela publicada não muda. Conversões que levavam a
                ela deixam de existir.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setRemovendo(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="min-h-11"
                onClick={() => {
                  setConteudo((c) => removerLinha(c, removendo.id))
                  setRemovendo(null)
                }}
              >
                Remover linha
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}

function Avisos({
  avisos,
  titulo = 'Não foi possível salvar. Corrija:',
}: {
  avisos: string[]
  titulo?: string
}) {
  if (avisos.length === 0) return null
  return (
    <div role="alert" className="text-sm text-vermelho">
      <p>{titulo}</p>
      <ul className="list-disc pl-5">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  )
}

/** Inteiro digitado: guarda o texto; so propaga quando e numero (vazio nao vira 0) e avisa a validade a quem salva. */
function CampoInteiro({
  id,
  valor,
  max,
  aoMudar,
  aoValidar,
}: {
  id: string
  valor: number
  max: number
  aoMudar: (n: number) => void
  aoValidar: (id: string, valido: boolean) => void
}) {
  const [texto, setTexto] = useState(String(valor))
  const valido = lerInteiro(texto, max) !== null
  useEffect(() => {
    aoValidar(id, valido)
    return () => aoValidar(id, true)
  }, [id, valido, aoValidar])
  return (
    <>
      <Input
        id={id}
        className="h-11"
        inputMode="numeric"
        aria-invalid={!valido}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          const n = lerInteiro(e.target.value, max)
          if (n !== null) aoMudar(n)
        }}
      />
      {!valido && <p className="text-sm text-vermelho">Confira este campo.</p>}
    </>
  )
}

function CategoriaBloco({
  categoria,
  linhas,
  rotulos,
  aoMudar,
  aoEditar,
  aoRemover,
  aoNova,
  aoValidar,
}: {
  categoria: Categoria
  linhas: LinhaDaTabela[]
  rotulos: Map<string, string>
  aoMudar: (p: Partial<Categoria>) => void
  aoEditar: (l: LinhaDaTabela) => void
  aoRemover: (l: LinhaDaTabela) => void
  aoNova: () => void
  aoValidar: (id: string, valido: boolean) => void
}) {
  const base = useId()
  const extra = categoria.pessoaExtra
  return (
    <section
      aria-labelledby={`${base}-titulo`}
      className="flex flex-col gap-3 rounded-xl border border-border p-4"
    >
      <h2 id={`${base}-titulo`} className="text-lg font-medium">
        {categoria.nome}
      </h2>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-inclu`}>Pessoas incluídas</Label>
          <CampoInteiro
            id={`${base}-inclu`}
            valor={categoria.pessoasIncluidas}
            max={99}
            aoMudar={(n) => aoMudar({ pessoasIncluidas: n })}
            aoValidar={aoValidar}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-tipo`}>Pessoa extra cobra</Label>
          <select
            id={`${base}-tipo`}
            className={SELECT}
            value={extra.tipo}
            onChange={(e) =>
              aoMudar({
                pessoaExtra:
                  e.target.value === 'fixo'
                    ? { tipo: 'fixo', valorCentavos: 0 }
                    : { tipo: 'percentual', percentual: 0 },
              })
            }
          >
            <option value="fixo">Valor fixo</option>
            <option value="percentual">Percentual do preço</option>
          </select>
        </div>
        {extra.tipo === 'fixo' ? (
          <div className={DINHEIRO}>
            <CampoDinheiro
              rotulo="Pessoa extra"
              valor={extra.valorCentavos}
              aoMudar={(n) => aoMudar({ pessoaExtra: { tipo: 'fixo', valorCentavos: n } })}
            />
          </div>
        ) : (
          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-pct`}>Pessoa extra (%)</Label>
            <CampoInteiro
              id={`${base}-pct`}
              valor={extra.percentual}
              max={9999}
              aoMudar={(n) => aoMudar({ pessoaExtra: { tipo: 'percentual', percentual: n } })}
              aoValidar={aoValidar}
            />
          </div>
        )}
      </div>

      {linhas.length === 0 && <Vazio texto="Nenhuma linha nesta categoria." />}
      <ul className="flex flex-col gap-2">
        {linhas.map((l) => (
          <li
            key={l.id}
            className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border p-3"
          >
            <div className="flex flex-col gap-1">
              <p className="flex flex-wrap gap-3">
                <strong>{rotulos.get(l.id)}</strong>
                <span>{formatarCentavos(l.precoCentavos)}</span>
                {l.baseAutomatica && (
                  <span className="text-sm text-muted-foreground">Modo automático</span>
                )}
              </p>
              <p className="text-sm text-muted-foreground">Vale para entradas em:</p>
              <ul className="ml-4 list-disc text-sm">
                {l.janelasEntrada.length === 0 ? (
                  <li>nenhuma faixa</li>
                ) : (
                  l.janelasEntrada.map((j, i) => <li key={i}>{textoDaJanela(j)}</li>)
                )}
              </ul>
            </div>
            <span className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => aoEditar(l)}
              >
                Editar<span className="sr-only"> {rotulos.get(l.id)}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => aoRemover(l)}
              >
                Remover<span className="sr-only"> {rotulos.get(l.id)}</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="min-h-11 self-start" onClick={aoNova}>
        Nova linha
      </Button>
    </section>
  )
}
