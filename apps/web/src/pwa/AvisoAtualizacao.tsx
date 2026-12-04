import { useRegisterSW } from 'virtual:pwa-register/react'

/** Nova versao do app: pergunta antes de recarregar (05-telas-e-fluxos.md §8). Nunca recarrega sozinho. */
export function AvisoAtualizacao() {
  const {
    needRefresh: [precisaAtualizar],
    updateServiceWorker,
  } = useRegisterSW()
  if (!precisaAtualizar) return null
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 flex items-center justify-center gap-4 bg-amber-400 p-3 text-slate-950">
      <span>Atualização disponível</span>
      <button type="button" onClick={() => updateServiceWorker(true)} className="min-h-11 rounded-lg bg-slate-950 px-4 text-amber-400">
        Recarregar
      </button>
    </div>
  )
}
