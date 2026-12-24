'use client'

import Link from 'next/link'
import { useState } from 'react'
import { MODES } from '@/lib/engine/config'
import type { Mode } from '@/lib/engine/types'

const ABOUT: Record<Mode, string> = {
  express: 'Para conhecer o teste. A margem de erro é larga.',
  complete: 'Equilíbrio entre duração e precisão. Recomendada.',
  advanced: 'A menor margem de erro. Reserve uma hora tranquila ou mais.',
}

export type SetupValues = { mode: Mode; age: number; extended: boolean; consent: true }

export function Setup({ signedIn, accounts, consented, term, busy, error, onStart }: { signedIn: boolean; accounts: boolean; consented: boolean; term: string | null; busy: boolean; error: string | null; onStart: (v: SetupValues) => void }) {
  const [mode, setMode] = useState<Mode>('complete')
  const [age, setAge] = useState('')
  const [extended, setExtended] = useState(false)
  const [consent, setConsent] = useState(false)
  const [tried, setTried] = useState(false)
  const n = Number(age)
  const ageError = !/^\d+$/.test(age) ? 'Informe sua idade em anos.' : n < 18 ? 'O teste é só para pessoas com 18 anos ou mais.' : n > 120 ? 'Confira a idade.' : null
  return (
    <form
      noValidate className="appear max-w-2xl"
      onSubmit={(e) => { e.preventDefault(); setTried(true); if (!ageError && consent) onStart({ mode, age: n, extended, consent: true }) }}
    >
      <h1 className="text-3xl sm:text-4xl">Preparar a avaliação</h1>
      <p className="mt-3 text-muted">São oito seções, cada uma com instruções e um exemplo. Entre elas você pode descansar o quanto quiser.</p>

      <fieldset className="mt-8">
        <legend className="text-lg font-semibold">Duração</legend>
        <div className="mt-3 grid gap-2.5">
          {(Object.keys(MODES) as Mode[]).map((m) => (
            <label key={m} className="option grid gap-x-4 px-4 py-3 sm:grid-cols-[7rem_9.5rem_1fr] sm:items-baseline">
              <input type="radio" name="mode" className="sr-only" checked={mode === m} onChange={() => setMode(m)} />
              <span className="font-semibold">{MODES[m].label}</span><span className="tabular-nums">{MODES[m].range}</span><span className="text-muted">{ABOUT[m]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-8 max-w-48">
        <label htmlFor="idade" className="block text-lg font-semibold">Sua idade</label>
        <input id="idade" inputMode="numeric" autoComplete="off" className="field mt-2" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-invalid={tried && !!ageError} aria-describedby={tried && ageError ? 'idade-erro' : undefined} />
      </div>
      {tried && ageError && <p id="idade-erro" role="alert" className="mt-1.5 text-bad">{ageError}</p>}

      <label className="mt-8 flex gap-3">
        <input type="checkbox" className="mt-1 size-5 shrink-0 accent-(--accent)" checked={extended} onChange={(e) => setExtended(e.target.checked)} />
        <span><span className="font-semibold">Tempo ampliado</span><span className="block text-muted">Dobra os prazos e o tempo de exposição. Use se você tem baixa visão, dislexia, limitação motora ou outra condição que torne a leitura ou a resposta mais lenta. O resultado registra que a condição foi outra.</span></span>
      </label>

      <section className="mt-8 rounded-lg bg-tint p-5">
        <h2 className="text-lg">Antes de aceitar</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>Este teste está em desenvolvimento e <strong>não foi validado</strong>. Ele não informa seu QI e não faz diagnóstico.</li>
          <li>{signedIn ? 'Suas respostas e o resultado ficam guardados na sua conta. Você pode baixar ou apagar tudo em Meus dados.' : 'Sem conta, nada fica guardado no servidor. O andamento existe só nesta aba: se você a fechar, ele se perde.'}</li>
          <li>Você pode parar quando quiser.</li>
        </ul>
        {signedIn && term && (
          <details className="mt-3"><summary className="cursor-pointer font-semibold text-accent">Ler o termo completo</summary><p className="mt-2 whitespace-pre-line font-serif">{term}</p></details>
        )}
        <label className="mt-4 flex gap-3">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--accent)" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span className="font-semibold">{signedIn ? 'Li o termo de avaliação e concordo com ele' : 'Entendi e quero continuar'}{consented ? ' (você já havia aceitado)' : ''}</span>
        </label>
        {tried && !consent && <p role="alert" className="mt-1.5 text-bad">Marque a caixa para continuar.</p>}
      </section>

      {error && <p role="alert" className="mt-5 text-bad">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button className="btn btn-main" disabled={busy}>{busy ? 'Preparando' : 'Começar'}</button>
        {accounts && !signedIn && <p className="text-muted">Quer guardar o resultado? <Link className="text-accent underline" href="/entrar?voltar=/avaliacao">Entre na sua conta</Link>.</p>}
      </div>
    </form>
  )
}
