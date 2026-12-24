'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { post, savedRef } from '@/lib/client'
import type { Report } from '@/lib/engine/types'
import { ReportView } from './report-view'

/** Resultado sem conta: recalculado a partir do estado cifrado guardado nesta aba. */
export function DemoResult() {
  const [state, set] = useState<{ report?: Report; error?: string }>({})
  useEffect(() => {
    const ref = savedRef.get()
    const run = ref?.startsWith('d.') ? post<Report>('/api/report', { ref }) : Promise.reject(new Error('Não há resultado nesta aba.'))
    run.then((report) => set({ report }), (e: Error) => set({ error: e.message }))
  }, [])
  if (state.report)
    return <><ReportView report={state.report} signedIn={false} /><p className="no-print mt-6"><Link href="/avaliacao" className="text-accent underline" onClick={() => savedRef.set(null)}>Fazer outra avaliação</Link></p></>
  if (state.error)
    return <><h1 className="text-3xl">Resultado indisponível</h1><p className="mt-3" role="alert">{state.error}</p><Link href="/avaliacao" className="btn btn-main mt-6">Ir para a avaliação</Link></>
  return <p className="text-muted">Calculando o resultado</p>
}
