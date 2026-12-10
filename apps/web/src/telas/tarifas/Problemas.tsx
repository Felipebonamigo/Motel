import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import type { ProblemaDaTela } from './texto-problemas.js'

/** Resultado de `validarTabela` sobre o rascunho, ao vivo. Erro bloqueia Publicar; aviso não. */
export function Problemas({ problemas }: { problemas: ProblemaDaTela[] }) {
  return (
    <section
      aria-labelledby="titulo-problemas"
      className="flex flex-col gap-2 rounded-xl border border-border p-4"
    >
      <h2 id="titulo-problemas" className="text-lg font-medium">
        Problemas
      </h2>
      {problemas.length === 0 ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <CheckCircle2 className="size-4" aria-hidden />
          Nenhum problema encontrado.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {problemas.map((p) => (
            <li key={p.texto} className="flex items-start gap-2">
              {p.severidade === 'erro' ? (
                <XCircle className="mt-0.5 size-4 shrink-0 text-vermelho" aria-hidden />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <span>
                <strong>{p.severidade === 'erro' ? 'Erro:' : 'Aviso:'}</strong> {p.texto}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
