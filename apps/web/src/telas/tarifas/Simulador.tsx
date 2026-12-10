import type { ConteudoTabela } from '@gestor/contratos'
import { useId, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { agoraSincronizado } from '../../dados/relogio.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { valorLocal } from './datas.js'
import { rotulosDasLinhas } from './rotulo.js'
import { simular, type FormularioSimulador } from './conta-simulada.js'

const SELECT = 'h-11 rounded-lg border border-input bg-transparent px-2.5 text-base'

/** Simulador (05 §6): `calcularConta` no rascunho, com a saída no lugar de "agora". */
export function Simulador({
  conteudo,
  motel,
}: {
  conteudo: ConteudoTabela
  motel: { fuso: string; congelamentoMin: number }
}) {
  const base = useId()
  const [f, setF] = useState<FormularioSimulador>(() => {
    const agora = valorLocal(agoraSincronizado().toISOString(), motel.fuso)
    return {
      categoriaId: conteudo.categorias[0]?.id ?? '',
      linhaId: null,
      entrada: agora,
      saida: agora,
      pessoas: '2',
    }
  })
  const mudar = (p: Partial<FormularioSimulador>) => setF((a) => ({ ...a, ...p }))
  const rotulos = useMemo(() => rotulosDasLinhas(conteudo.linhas, conteudo.categorias), [conteudo])
  const resultado = useMemo(() => simular(conteudo, motel, f), [conteudo, motel, f])
  // a categoria ou linha escolhida pode ter sumido do rascunho: cai no automático em vez de calcular com id velho
  const linhas = conteudo.linhas.filter((l) => l.categoriaId === f.categoriaId)

  return (
    <section
      aria-labelledby={`${base}-titulo`}
      className="flex flex-col gap-3 rounded-xl border border-border p-4"
    >
      <h2 id={`${base}-titulo`} className="text-lg font-medium">
        Simulador
      </h2>
      <p className="text-sm text-muted-foreground">
        Calcula com o rascunho aberto, ainda sem publicar.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-cat`}>Categoria</Label>
          <select
            id={`${base}-cat`}
            className={SELECT}
            value={f.categoriaId}
            onChange={(e) => mudar({ categoriaId: e.target.value, linhaId: null })}
          >
            {conteudo.categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-linha`}>Tarifa</Label>
          <select
            id={`${base}-linha`}
            className={SELECT}
            value={linhas.some((l) => l.id === f.linhaId) ? (f.linhaId ?? '') : ''}
            onChange={(e) => mudar({ linhaId: e.target.value || null })}
          >
            <option value="">Automático</option>
            {linhas.map((l) => (
              <option key={l.id} value={l.id}>
                {rotulos.get(l.id)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-ent`}>Entrada</Label>
          <Input
            id={`${base}-ent`}
            type="datetime-local"
            className="h-11"
            value={f.entrada}
            onChange={(e) => mudar({ entrada: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-sai`}>Saída</Label>
          <Input
            id={`${base}-sai`}
            type="datetime-local"
            className="h-11"
            value={f.saida}
            onChange={(e) => mudar({ saida: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${base}-pes`}>Pessoas</Label>
          <Input
            id={`${base}-pes`}
            className="h-11"
            inputMode="numeric"
            value={f.pessoas}
            onChange={(e) => mudar({ pessoas: e.target.value })}
          />
        </div>
      </div>
      {resultado.ok ? (
        <div aria-live="polite" className="flex flex-col gap-1">
          <ul className="list-disc pl-5">
            {resultado.itens.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="text-lg font-semibold">{`Total ${formatarCentavos(resultado.totalCentavos)}`}</p>
        </div>
      ) : (
        <p role="status" className="text-sm text-vermelho">
          {resultado.mensagem}
        </p>
      )}
    </section>
  )
}
