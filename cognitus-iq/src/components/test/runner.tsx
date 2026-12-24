'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ItemPlayer } from '@/components/item-player'
import { CallError, post, savedRef } from '@/lib/client'
import { DOMAIN_INFO } from '@/lib/engine/config'
import type { Action, Answer, View } from '@/lib/engine/types'
import { SectionIntro } from './intro'
import { Setup, type SetupValues } from './setup'

type Reply = { ref: string; view: View }

function Clock({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const end = performance.now() + seconds * 1000
    const t = setInterval(() => setLeft(Math.max(0, Math.round((end - performance.now()) / 1000))), 500)
    return () => clearInterval(t)
  }, [seconds])
  if (left === 0) return <span>Última questão da seção</span>
  return <span role="timer" className="tabular-nums" aria-label={`Tempo restante da seção: ${Math.ceil(left / 60)} minutos`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
}

function Countdown({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(3)
  useEffect(() => {
    const t = setTimeout(() => (n > 1 ? setN(n - 1) : onDone()), 800)
    return () => clearTimeout(t)
  }, [n, onDone])
  return <p className="grid h-64 place-items-center text-7xl font-semibold tabular-nums" role="status">{n}</p>
}

/** Pausa curta antes de cada questão rápida, para o olhar voltar ao mesmo ponto. */
function Fixate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { const t = setTimeout(() => setReady(true), 450); return () => clearTimeout(t) }, [])
  return ready ? children : <p className="grid h-40 max-w-xl place-items-center text-4xl text-muted" aria-hidden>+</p>
}

export function Runner({ signedIn, accounts, consented, term, openRef }: { signedIn: boolean; accounts: boolean; consented: boolean; term: string | null; openRef: string | null }) {
  const router = useRouter()
  const [stage, setStage] = useState<'loading' | 'setup' | 'test' | 'done'>('loading')
  const [reply, setReply] = useState<Reply | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; retry: Action | null } | null>(null)
  const [counting, setCounting] = useState(false)
  const [notice, setNotice] = useState(false)
  const ref = useRef<string | null>(null)
  const blurs = useRef(0)
  const presenting = useRef(false)
  const locked = useRef(false)

  const accept = useCallback((r: Reply) => {
    ref.current = r.ref
    savedRef.set(r.ref)
    blurs.current = 0
    presenting.current = false
    setNotice(r.view.phase === 'item' && r.view.notice === 'replaced')
    setReply(r)
    if (r.view.phase === 'done') {
      setStage('done')
      if (r.ref.startsWith('s.')) savedRef.set(null)
      router.push(r.ref.startsWith('s.') ? `/resultado/${r.ref.slice(2)}` : '/resultado')
    } else {
      setStage('test')
      window.scrollTo(0, 0)
    }
  }, [router])

  const act = useCallback(async (action: Action) => {
    if (locked.current || !ref.current) return
    locked.current = true
    setBusy(true)
    setError(null)
    try {
      try {
        accept(await post<Reply>('/api/session/act', { ref: ref.current, action }))
      } catch (e) {
        // A resposta pode ter sido gravada sem que o retorno chegasse aqui: pede a posição atual.
        if (e instanceof CallError && e.status === 409 && action.type !== 'resume') accept(await post<Reply>('/api/session/act', { ref: ref.current, action: { type: 'resume' } }))
        else throw e
      }
    } catch (e) {
      const c = e instanceof CallError ? e : new CallError('Não foi possível concluir.', 500)
      const lost = c.status === 409 || c.status === 404 || c.status === 400
      if (lost) { savedRef.set(null); ref.current = null; setStage('setup') }
      setError({ message: c.message, retry: lost ? null : action })
    } finally {
      locked.current = false
      setBusy(false)
    }
  }, [accept])

  useEffect(() => {
    // Abre a avaliação em curso, se houver: a escolhida em Meus dados, ou a desta aba.
    const saved = openRef ?? savedRef.get()
    ref.current = saved
    const t = setTimeout(() => { if (saved) void act({ type: 'resume' }); else setStage('setup') }, 0)
    return () => clearTimeout(t)
  }, [act, openRef])

  const item = stage === 'test' && reply?.view.phase === 'item' ? reply.view : null
  const speeded = item?.domain === 'VEL'
  useEffect(() => {
    if (!item) return
    const onHide = () => {
      if (document.hidden) blurs.current += 1
      // Sair no meio de um estímulo de memória ou de uma questão com prazo: a questão é trocada na volta.
      else if (presenting.current || speeded) void act({ type: 'resume' })
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [item, speeded, act])

  const start = async (v: SetupValues) => {
    setBusy(true)
    setError(null)
    try { accept(await post<Reply>('/api/session', v)) } catch (e) { setError({ message: e instanceof CallError ? e.message : 'Não foi possível começar.', retry: null }) } finally { setBusy(false) }
  }

  const begin = () => { if (reply?.view.phase === 'intro' && reply.view.domain === 'VEL') setCounting(true); else void act({ type: 'begin' }) }
  const afterCount = useCallback(() => { setCounting(false); void act({ type: 'begin' }) }, [act])
  const onAnswer = useCallback((answer: Answer, rtMs: number) => {
    if (item) void act({ type: 'answer', itemId: item.item.id, answer, rtMs: Math.round(rtMs), blurs: Math.min(100, blurs.current) })
  }, [act, item])
  const onPresenting = useCallback((on: boolean) => { presenting.current = on }, [])

  const view = reply?.view
  return (
    <div className="flex flex-1 flex-col">
      {stage === 'test' && view && view.phase !== 'done' && (
        <section aria-label="Andamento" className="border-b border-line">
          <div className="mx-auto max-w-4xl px-4 py-3 sm:px-6">
            <div className="flex items-baseline justify-between gap-4 text-[0.95rem]">
              <p><span className="font-semibold">{DOMAIN_INFO[view.domain].short}</span> <span className="text-muted">seção {view.index + 1} de {view.total}{view.phase === 'item' ? `, questão ${view.number} de até ${view.maxItems}` : ''}</span></p>
              {item && !speeded && <Clock key={item.item.id} seconds={item.remainingSeconds} />}
            </div>
            <div className="mt-2 grid grid-cols-8 gap-1" role="progressbar" aria-label="Seções concluídas" aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={view.index}>
              {Array.from({ length: view.total }, (_, i) => <span key={i} className={`h-1.5 rounded-full ${i < view.index ? 'bg-accent' : i === view.index ? 'bg-band' : 'bg-line'}`} />)}
            </div>
          </div>
        </section>
      )}
      <main id="conteudo" className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10" aria-busy={busy}>
        {stage === 'loading' && <p className="text-muted">{error ? null : 'Abrindo a avaliação'}</p>}
        {stage === 'done' && <p className="text-lg">Avaliação concluída. Abrindo o resultado.</p>}
        {stage === 'setup' && <Setup {...{ signedIn, accounts, consented, term, busy }} error={error?.message ?? null} onStart={start} />}
        {stage === 'test' && view?.phase === 'intro' && (counting ? <Countdown onDone={afterCount} /> : <SectionIntro key={view.domain} view={view} busy={busy} onBegin={begin} />)}
        {item && (
          <>
            <h1 className="sr-only">{DOMAIN_INFO[item.domain].name}, questão {item.number}</h1>
            {notice && <p role="status" className="mb-5 rounded-md bg-tint px-4 py-3">A questão foi interrompida e trocada por outra. A anterior não conta.</p>}
            {speeded
              ? <Fixate key={item.item.id}><ItemPlayer item={item.item} busy={busy} onAnswer={onAnswer} /></Fixate>
              : <ItemPlayer key={item.item.id} item={item.item} busy={busy} onAnswer={onAnswer} onPresenting={onPresenting} />}
          </>
        )}
        {error?.retry && stage !== 'setup' && (
          <div role="alert" className="mt-6 max-w-2xl rounded-lg border border-bad p-4">
            <p>{error.message}</p>
            <button className="btn btn-main mt-3" disabled={busy} onClick={() => act(error.retry!)}>Tentar de novo</button>
          </div>
        )}
        {stage === 'test' && (
          <p className="mt-12 text-[0.95rem] text-muted">
            <Link href="/" className="underline" onClick={(e) => { if (!confirm(signedIn ? 'Sair da avaliação? Você pode continuar depois em Meus dados.' : 'Sair da avaliação? Você pode voltar enquanto esta aba estiver aberta.')) e.preventDefault() }}>Sair da avaliação</Link>
          </p>
        )}
      </main>
    </div>
  )
}
