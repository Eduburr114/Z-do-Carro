import type { Figure, Fill, Prim } from '@/lib/engine/types'

const fill: Record<Fill, string> = { none: 'var(--surface)', gray: 'var(--fig-gray)', solid: 'var(--fig)', paper: 'var(--paper)' }

const poly = (n: number, r: number, inner = 1) =>
  Array.from({ length: inner === 1 ? n : 2 * n }, (_, i) => {
    const k = inner === 1 ? n : 2 * n
    const a = -Math.PI / 2 + (2 * Math.PI * i) / k
    const q = i % 2 && inner !== 1 ? r * inner : r
    return `${(q * Math.cos(a)).toFixed(2)},${(q * Math.sin(a)).toFixed(2)}`
  }).join(' ')

function Shape({ p }: { p: Prim }) {
  if ('pts' in p && p.s === 'poly') return <polygon points={p.pts.map((q) => q.join(',')).join(' ')} fill={fill[p.f]} stroke="var(--fig)" strokeWidth={2} strokeLinejoin="round" />
  if ('pts' in p) {
    const [a, b] = p.pts
    return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--accent)" strokeWidth={2.2} strokeDasharray="5 4" />
  }
  const { r } = p
  const common = { fill: fill[p.f], stroke: 'var(--fig)', strokeWidth: Math.max(1.6, r * 0.11), strokeLinejoin: 'round' as const }
  const s = r * 0.88
  const t = r * 0.36
  const el = {
    circle: () => <circle r={r * 0.92} {...common} />,
    square: () => <rect x={-s} y={-s} width={2 * s} height={2 * s} {...common} />,
    triangle: () => <polygon points={poly(3, r * 1.1)} {...common} />,
    pentagon: () => <polygon points={poly(5, r)} {...common} />,
    star: () => <polygon points={poly(5, r * 1.1, 0.45)} {...common} />,
    plus: () => <path d={`M${-t} ${-r}H${t}V${-t}H${r}V${t}H${t}V${r}H${-t}V${t}H${-r}V${-t}H${-t}Z`} {...common} />,
    arrow: () => <path d={`M0 ${-r}L${r * 0.8} ${-r * 0.05}H${t}V${r}H${-t}V${-r * 0.05}H${-r * 0.8}Z`} {...common} />,
    line: () => <line x1={-r} x2={r} stroke="var(--fig)" strokeWidth={3.4} strokeLinecap="round" />,
  }[p.s]()
  return <g transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}>{el}</g>
}

/** Figura do item. O texto alternativo é neutro de propósito: descrevê-la entregaria a resposta. */
export function FigureView({ f, className = '', label }: { f: Figure; className?: string; label?: string }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  if (f.k === 'grid') {
    const c = 92 / f.n
    return (
      <svg viewBox="0 0 100 100" className={className} {...a11y}>
        {f.v.map((v, i) => (
          // contorno separado do preenchimento: casas vizinhas da mesma cor continuam contáveis
          <g key={i} transform={`translate(${4 + (i % f.n) * c} ${4 + Math.floor(i / f.n) * c})`}>
            <rect width={c} height={c} fill="var(--surface)" stroke="var(--fig)" strokeWidth={1.4} />
            {v > 0 && <rect x={2} y={2} width={c - 4} height={c - 4} fill={fill[v === 1 ? 'gray' : 'solid']} />}
          </g>
        ))}
      </svg>
    )
  }
  return (
    <svg viewBox={f.sheet ? '-3 -3 106 106' : '0 0 100 100'} className={className} {...a11y}>
      {f.sheet && <rect width={100} height={100} fill="none" stroke="var(--fig-gray)" strokeWidth={1.2} strokeDasharray="3 3" />}
      {f.p.map((p, i) => <Shape key={i} p={p} />)}
    </svg>
  )
}

export function Glyph({ name, className = 'size-9' }: { name: string; className?: string }) {
  return <FigureView className={className} f={{ k: 'prims', p: [{ s: name as 'circle', x: 50, y: 50, r: 38, f: 'solid', rot: 0 }] }} />
}
