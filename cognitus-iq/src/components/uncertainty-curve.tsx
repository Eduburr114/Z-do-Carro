/** Distribuição da estimativa sobre a régua de níveis, com o intervalo de 95% preenchido. */
export function UncertaintyCurve({ xs, ys, lo, hi, mid, ticks, label, className = '' }: { xs: number[]; ys: number[]; lo: number; hi: number; mid: number; ticks: { x: number; text: string }[]; label: string; className?: string }) {
  const [x0, x1] = [xs[0], xs[xs.length - 1]]
  const W = 600
  const H = 210
  const base = 172
  const px = (x: number) => 14 + ((x - x0) / (x1 - x0)) * (W - 28)
  const max = Math.max(...ys)
  // A altura acompanha a concentração: mais certeza, curva mais alta e estreita.
  const peak = Math.min(150, 60 + 60 * (max / (xs[1] - xs[0])))
  const py = (y: number) => base - (y / max) * peak
  const at = (x: number) => { const i = Math.max(1, xs.findIndex((v) => v >= x)); const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]) }
  const pt = (x: number, y: number) => `${px(x).toFixed(1)} ${py(y).toFixed(1)}`
  const line = xs.map((x, i) => pt(x, ys[i])).join('L')
  const inside = [pt(lo, at(lo)), ...xs.flatMap((x, i) => (x > lo && x < hi ? [pt(x, ys[i])] : [])), pt(hi, at(hi))].join('L')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={className}>
      <path d={`M${px(lo).toFixed(1)} ${base}L${inside}L${px(hi).toFixed(1)} ${base}Z`} fill="var(--band)" fillOpacity={0.38} />
      <path d={`M${line}`} fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinejoin="round" />
      <path d={`M${px(mid).toFixed(1)} ${base}V${py(at(mid)).toFixed(1)}`} stroke="var(--accent)" strokeWidth={2.5} />
      <path d={`M14 ${base}H${W - 14}`} stroke="var(--ink)" strokeWidth={1.5} />
      {ticks.map((t) => (
        <g key={t.x}><path d={`M${px(t.x)} ${base}v7`} stroke="var(--ink)" strokeWidth={1.5} /><text x={px(t.x)} y={base + 28} textAnchor="middle" fontSize={17} fill="var(--muted)">{t.text}</text></g>
      ))}
    </svg>
  )
}
