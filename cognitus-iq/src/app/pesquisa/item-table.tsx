'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DOMAIN_INFO } from '@/lib/engine/config'
import { DOMAINS, type Domain } from '@/lib/engine/types'

export type ItemRow = { id: string; domain: Domain; level: number; family: string; model: string; status: 'active' | 'under_review' | 'retired'; a: number; b: number; c: number; params: 'provisional' | 'calibrated'; n: number; correct: number | null; medianRt: number | null }
export const ITEM_STATUS = { active: 'Em uso', under_review: 'Em revisão', retired: 'Retirada' }
const f = (v: number, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })

export function ItemTable({ items }: { items: ItemRow[] }) {
  const [domain, setDomain] = useState<Domain>('LOG')
  const [status, setStatus] = useState('')
  const rows = useMemo(() => items.filter((i) => i.domain === domain && (!status || i.status === status)), [items, domain, status])
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-4">
        <label className="font-semibold">Domínio<select className="field mt-1.5 font-normal" value={domain} onChange={(e) => setDomain(e.target.value as Domain)}>{DOMAINS.map((d) => <option key={d} value={d}>{DOMAIN_INFO[d].name}</option>)}</select></label>
        <label className="font-semibold">Situação<select className="field mt-1.5 font-normal" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todas</option>{Object.entries(ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <div className="mt-4 max-h-[36rem] overflow-auto" tabIndex={0} role="region" aria-label="Tabela de questões">
        <table className="w-full min-w-[52rem] text-left tabular-nums">
          <thead className="sticky top-0 bg-bg"><tr className="border-b border-ink">{['Questão', 'Tipo', 'Discriminação', 'Dificuldade', 'Acaso', 'Origem', 'Respostas', 'Acertos', 'Tempo mediano', 'Situação'].map((t) => <th key={t} className="py-2 pr-4 font-semibold">{t}</th>)}</tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id} className="border-b border-line">
                <th scope="row" className="py-2 pr-4 font-normal"><Link className="text-accent underline" href={`/pesquisa/${i.id}`}>{i.id}</Link></th>
                <td className="py-2 pr-4">{i.family}</td><td className="py-2 pr-4">{f(i.a)}</td><td className="py-2 pr-4">{f(i.b)}</td><td className="py-2 pr-4">{f(i.c)}</td>
                <td className="py-2 pr-4">{i.params === 'calibrated' ? 'calibrada' : 'provisória'}</td><td className="py-2 pr-4">{i.n}</td>
                <td className="py-2 pr-4">{i.correct === null ? '' : `${f(i.correct * 100, 0)}%`}</td><td className="py-2 pr-4">{i.medianRt === null ? '' : `${f(i.medianRt / 1000, 1)} s`}</td><td className="py-2 pr-4">{ITEM_STATUS[i.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
