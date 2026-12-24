'use client'

import { useState } from 'react'
import { UncertaintyCurve } from '@/components/uncertainty-curve'
import { LEVEL_NAMES, level, num } from '@/components/report/text'
import { GRID, eap, posterior, type Scored } from '@/lib/engine/irt'

const FROM = GRID.findIndex((t) => t >= -3)
const TO = GRID.findIndex((t) => t > 3)
const MAX = 12

/** O mesmo cálculo do teste, com acertos e erros escolhidos pelo visitante e questões hipotéticas. */
export function HomeDemo() {
  const [rs, setRs] = useState<Scored[]>([])
  const e = eap(rs)
  const w = posterior(rs)
  const next = Math.max(-2.4, Math.min(2.4, e.theta))
  const add = (x: 0 | 1) => setRs([...rs, { x, a: 1.2, b: next, c: 0 }])
  const [mid, lo, hi] = [level(e.theta), level(e.lo), level(e.hi)]
  return (
    <figure className="rounded-xl bg-surface p-4 sm:p-6">
      <figcaption className="font-semibold">Experimente: responda por alguém imaginário</figcaption>
      <UncertaintyCurve
        className="mt-2 w-full" xs={GRID.slice(FROM, TO).map(level)} ys={w.slice(FROM, TO)} lo={lo} hi={hi} mid={mid} ticks={LEVEL_NAMES.map((_, i) => ({ x: i + 1, text: String(i + 1) }))}
        label={`Curva da estimativa: nível ${num(mid)}, entre ${num(lo)} e ${num(hi)}.`}
      />
      <p className="mt-1 min-h-[3.2em] text-lg" aria-live="polite">
        {rs.length === 0 ? 'Antes da primeira resposta, quase tudo é possível.' : <>Depois de {rs.length} {rs.length === 1 ? 'resposta' : 'respostas'}: nível <strong>{num(mid)}</strong>, margem de {num(lo)} a {num(hi)}.</>}
        {rs.length < MAX && <span className="block text-base text-muted">Próxima questão: nível {num(level(next))}</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        {rs.length < MAX ? (
          <>
            <button className="btn btn-main" onClick={() => add(1)}>Acertou</button>
            <button className="btn btn-soft" onClick={() => add(0)}>Errou</button>
          </>
        ) : <span>É assim que o teste decide quando parar.</span>}
        {rs.length > 0 && <button className="btn hover:bg-tint" onClick={() => setRs([])}>Recomeçar</button>}
      </div>
    </figure>
  )
}
