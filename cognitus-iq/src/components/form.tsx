'use client'

import { useActionState } from 'react'
import type { FormState } from '@/app/(conta)/actions'

/** Formulário ligado a uma ação do servidor, com aviso de erro ou sucesso. */
export function ActionForm({ action, submit, children, className = '', soft = false, confirm: ask }: { action: (p: FormState, f: FormData) => Promise<FormState>; submit: string; children?: React.ReactNode; className?: string; soft?: boolean; confirm?: string }) {
  const [state, run, busy] = useActionState(action, null)
  return (
    <form action={run} className={className} onSubmit={(e) => { if (ask && !window.confirm(ask)) e.preventDefault() }}>
      {children}
      {state?.error && <p role="alert" className="mt-3 text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="mt-3 text-good">{state.ok}</p>}
      <button className={`btn mt-4 ${soft ? 'btn-soft' : 'btn-main'}`} disabled={busy}>{busy ? 'Enviando' : submit}</button>
    </form>
  )
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `campo-${input.name}`
  return (
    <div className="mt-4">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} className="field mt-1.5" aria-describedby={hint ? `${id}-dica` : undefined} {...input} />
      {hint && <p id={`${id}-dica`} className="mt-1 text-[0.95rem] text-muted">{hint}</p>}
    </div>
  )
}

export function Select({ label, name, value, options, empty = 'Prefiro não informar' }: { label: string; name: string; value?: string | null; options: Record<string, string>; empty?: string }) {
  return (
    <div>
      <label htmlFor={`campo-${name}`} className="font-semibold">{label}</label>
      <select key={value} id={`campo-${name}`} name={name} defaultValue={value ?? ''} className="field mt-1.5">
        <option value="">{empty}</option>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
  )
}
