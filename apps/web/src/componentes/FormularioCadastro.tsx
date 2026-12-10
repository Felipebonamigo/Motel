import { ESQUEMAS_DADOS, type TipoComando } from '@gestor/contratos'
import { useId, useState, type FormEvent } from 'react'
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
import { CampoDinheiro } from './CampoDinheiro.js'
import { BotaoComando } from '../comandos/BotaoComando.js'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useComando } from '../comandos/useComando.js'

export type Campo =
  | { nome: string; rotulo: string; tipo: 'texto' }
  | { nome: string; rotulo: string; tipo: 'inteiro' }
  | { nome: string; rotulo: string; tipo: 'senha' }
  | { nome: string; rotulo: string; tipo: 'dinheiro' }
  | { nome: string; rotulo: string; tipo: 'caixa'; avisoAoDesmarcar?: string }
  | {
      nome: string
      rotulo: string
      tipo: 'selecao'
      opcoes: ReadonlyArray<{ valor: string; rotulo: string }>
    }

type Valor = string | boolean | number
type Valores = Record<string, Valor>

interface Props {
  titulo: string
  /** Comando cujo schema Zod valida os dados (ESQUEMAS_DADOS). Ex.: `categoria.salvar`. */
  comando: TipoComando
  campos: readonly Campo[]
  /** Valores de partida por campo (inteiro como numero). Campo ausente comeca vazio/desmarcado. */
  inicial: Record<string, string | number | boolean>
  /**
   * Campos fixos do comando que nao aparecem na tela. Ao editar, `{ id }`; ao criar, sem `id`:
   * nos comandos `*.salvar` o id presente significa "alterar" (04-comandos-e-api.md §5), e o servidor gera o da nova linha.
   */
  fixos?: Record<string, unknown>
  aoFechar: () => void
}

function paraValores(campos: readonly Campo[], inicial: Props['inicial']): Valores {
  return Object.fromEntries(
    campos.map((c) => {
      const v = inicial[c.nome]
      if (c.tipo === 'caixa') return [c.nome, v === true]
      if (c.tipo === 'dinheiro') return [c.nome, typeof v === 'number' ? v : 0]
      return [c.nome, v === undefined ? '' : String(v)]
    }),
  )
}

const AVISO_DESATIVAR = 'Ao desativar, deixa de aparecer nas escolhas.'

/** Texto digitado -> valor do comando. Inteiro invalido vira NaN, que o schema recusa. */
function paraDados(campos: readonly Campo[], v: Valores): Record<string, unknown> {
  return Object.fromEntries(
    campos.map((c) => {
      const x = v[c.nome]
      if (c.tipo === 'inteiro')
        return [
          c.nome,
          typeof x === 'string' && /^\d+$/.test(x.trim()) ? Number(x.trim()) : Number.NaN,
        ]
      // senha vai como digitada (espaco conta); o resto perde espaco nas pontas
      if (c.tipo === 'senha') return [c.nome, x]
      return [c.nome, typeof x === 'string' ? x.trim() : x]
    }),
  )
}

/**
 * Dialogo generico de cadastro (Tasks 6-8): valida pelo schema do comando e envia com `useComando`.
 * Monte-o so enquanto aberto (`{aberto && <FormularioCadastro .../>}`): o estado nasce com ele.
 */
export function FormularioCadastro({ titulo, comando, campos, inicial, fixos, aoFechar }: Props) {
  const base = useId()
  const [valores, setValores] = useState<Valores>(() => paraValores(campos, inicial))
  const [invalidos, setInvalidos] = useState<ReadonlySet<string>>(new Set())
  const { enviar, enviando, erro, limpar } = useComando(comando)

  function mudar(nome: string, valor: Valor) {
    limpar()
    setValores((atual) => ({ ...atual, [nome]: valor }))
  }

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    const dados = { ...fixos, ...paraDados(campos, valores) }
    const r = ESQUEMAS_DADOS[comando].safeParse(dados)
    if (!r.success) {
      setInvalidos(new Set(r.error.issues.map((i) => String(i.path[0] ?? ''))))
      return
    }
    setInvalidos(new Set())
    const resposta = await enviar(r.data)
    if (resposta !== undefined) aoFechar()
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={(e) => void aoEnviar(e)}>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>Preencha os campos e salve.</DialogDescription>
          </DialogHeader>
          {campos.map((c) => {
            const id = `${base}-${c.nome}`
            const invalido = invalidos.has(c.nome)
            const aviso = invalido ? (
              <p className="text-sm text-vermelho">Confira este campo.</p>
            ) : null
            if (c.tipo === 'caixa') {
              // Aviso (sem bloquear) so para "ativo/ativa" que estava marcado e foi desmarcado.
              const desativando =
                (c.nome === 'ativa' || c.nome === 'ativo') &&
                inicial[c.nome] === true &&
                valores[c.nome] === false
              return (
                <div key={c.nome} className="grid gap-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      id={id}
                      type="checkbox"
                      className="size-5"
                      checked={valores[c.nome] === true}
                      onChange={(e) => mudar(c.nome, e.target.checked)}
                    />
                    <Label htmlFor={id}>{c.rotulo}</Label>
                  </div>
                  {desativando && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {c.avisoAoDesmarcar ?? AVISO_DESATIVAR}
                    </p>
                  )}
                </div>
              )
            }
            if (c.tipo === 'dinheiro') {
              return (
                <div
                  key={c.nome}
                  className="grid gap-1.5 [&_input]:h-11 [&_input]:rounded-lg [&_input]:border [&_input]:border-input [&_input]:px-2.5 [&_input]:text-base"
                >
                  <CampoDinheiro
                    rotulo={c.rotulo}
                    valor={Number(valores[c.nome])}
                    aoMudar={(n) => mudar(c.nome, n)}
                  />
                  {aviso}
                </div>
              )
            }
            return (
              <div key={c.nome} className="grid gap-1.5">
                <Label htmlFor={id}>{c.rotulo}</Label>
                {c.tipo === 'selecao' ? (
                  <select
                    id={id}
                    aria-invalid={invalido}
                    className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-base"
                    value={String(valores[c.nome])}
                    onChange={(e) => mudar(c.nome, e.target.value)}
                  >
                    <option value="">Escolha…</option>
                    {c.opcoes.map((o) => (
                      <option key={o.valor} value={o.valor}>
                        {o.rotulo}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={id}
                    aria-invalid={invalido}
                    className="h-11"
                    inputMode={c.tipo === 'inteiro' ? 'numeric' : undefined}
                    {...(c.tipo === 'senha' ? { type: 'password', autoComplete: 'new-password' } : {})}
                    value={String(valores[c.nome])}
                    onChange={(e) => mudar(c.nome, e.target.value)}
                  />
                )}
                {aviso}
              </div>
            )
          })}
          {erro && (
            <p role="alert" className="text-sm text-vermelho">
              {mensagemDeErro(erro.codigo)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
              Cancelar
            </Button>
            <BotaoComando type="submit" enviando={enviando} className="min-h-11">
              Salvar
            </BotaoComando>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
