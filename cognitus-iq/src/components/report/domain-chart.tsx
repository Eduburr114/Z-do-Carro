'use client'

import { CartesianGrid, ErrorBar, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { DOMAIN_INFO } from '@/lib/engine/config'
import type { DomainReport } from '@/lib/engine/types'
import { level, num } from './text'

type Row = { x: number; y: number; name: string; lo: number; hi: number; err: [number, number]; items: number }

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Row }[] }) {
  const r = payload?.[0]?.payload
  if (!active || !r) return null
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-[0.95rem] shadow-md">
      <p className="font-semibold">{r.name}</p>
      <p className="tabular-nums">{num(r.x)}, entre {num(r.lo)} e {num(r.hi)}</p>
      <p className="text-muted">{r.items} questões válidas</p>
    </div>
  )
}

/** Um ponto por domínio com intervalo de 95%. Com normas, a escala é o índice; sem normas, o nível de dificuldade. */
export function DomainChart({ domains, normed }: { domains: DomainReport[]; normed: boolean }) {
  const rows: Row[] = domains.map((d, i) => {
    const [x, lo, hi] = normed && d.index ? [d.index.score, d.index.lo, d.index.hi] : [level(d.theta), level(d.lo), level(d.hi)]
    return { x, y: domains.length - i, name: DOMAIN_INFO[d.domain].short, lo, hi, err: [x - lo, hi - x], items: d.items }
  })
  const axis = { stroke: 'var(--line)', tick: { fill: 'var(--muted)', fontSize: 14 }, tickLine: false }
  return (
    <div className="h-96 w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 384 }}>
        <ScatterChart accessibilityLayer={false} margin={{ top: 8, right: 16, bottom: 28, left: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--line)" />
          <XAxis type="number" dataKey="x" domain={normed ? [55, 145] : [0, 6]} ticks={normed ? [55, 70, 85, 100, 115, 130, 145] : [0, 1, 2, 3, 4, 5, 6]} {...axis} label={{ value: normed ? 'Índice (média 100, desvio-padrão 15)' : 'Nível de dificuldade alcançado', position: 'bottom', fill: 'var(--muted)', fontSize: 14 }} />
          <YAxis type="number" dataKey="y" domain={[0.5, domains.length + 0.5]} ticks={rows.map((r) => r.y)} tickFormatter={(v: number) => rows.find((r) => r.y === v)?.name ?? ''} width={104} {...axis} tick={{ fill: 'var(--ink)', fontSize: 15 }} axisLine={false} />
          <Tooltip content={(p) => <Tip active={p.active} payload={p.payload as readonly { payload?: Row }[]} />} cursor={false} />
          <Scatter data={rows} isAnimationActive={false} shape={(p: { cx?: number; cy?: number }) => <g><circle cx={p.cx} cy={p.cy} r={18} fill="transparent" /><circle cx={p.cx} cy={p.cy} r={6.5} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} /></g>}>
            <ErrorBar dataKey="err" direction="x" width={0} strokeWidth={2.5} stroke="var(--band)" />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}
