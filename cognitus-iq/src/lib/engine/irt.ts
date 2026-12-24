/** TRI logística de 2 e 3 parâmetros (D = 1). Conferida contra psychometrics/cognitus_psych/irt.py. */
type P = { a: number; b: number; c: number }
export type Scored = P & { x: 0 | 1 }

const N = 121
export const GRID = Array.from({ length: N }, (_, i) => -6 + (12 * i) / (N - 1))
const PRIOR = GRID.map((t) => Math.exp(-0.5 * t * t))

export const prob = (t: number, { a, b, c }: P) => c + (1 - c) / (1 + Math.exp(-a * (t - b)))

export function info(t: number, p: P): number {
  const q = prob(t, p)
  return p.a ** 2 * ((q - p.c) / (1 - p.c)) ** 2 * ((1 - q) / q)
}

export type Estimate = { theta: number; se: number; lo: number; hi: number }

export function posterior(rs: Scored[]): number[] {
  const ll = GRID.map((t) => rs.reduce((s, r) => s + Math.log(r.x ? prob(t, r) : 1 - prob(t, r)), 0))
  const max = Math.max(...ll)
  const w = ll.map((l, i) => Math.exp(l - max) * PRIOR[i])
  const tot = w.reduce((s, v) => s + v, 0)
  return w.map((v) => v / tot)
}

/** Média, desvio-padrão e quantis 2,5% e 97,5% da distribuição a posteriori. */
export function eap(rs: Scored[]): Estimate {
  const w = posterior(rs)
  const theta = w.reduce((s, v, i) => s + v * GRID[i], 0)
  const se = Math.sqrt(w.reduce((s, v, i) => s + v * (GRID[i] - theta) ** 2, 0))
  const mid: number[] = []
  w.reduce((cum, v) => {
    mid.push(cum + v / 2)
    return cum + v
  }, 0)
  const quantile = (q: number) => {
    const i = mid.findIndex((m) => m >= q)
    if (i <= 0) return GRID[i === 0 ? 0 : N - 1]
    return GRID[i - 1] + ((q - mid[i - 1]) / (mid[i] - mid[i - 1])) * (GRID[i] - GRID[i - 1])
  }
  return { theta, se, lo: quantile(0.025), hi: quantile(0.975) }
}

/** Estatística lz de ajuste da pessoa, somada entre domínios (cada um com seu θ). */
export function lz(groups: { theta: number; responses: Scored[] }[]): number | null {
  let d = 0
  let v = 0
  for (const g of groups)
    for (const r of g.responses) {
      const p = prob(g.theta, r)
      const lp = Math.log(p)
      const lq = Math.log(1 - p)
      d += (r.x ? lp : lq) - (p * lp + (1 - p) * lq)
      v += p * (1 - p) * (lp - lq) ** 2
    }
  return v > 0 ? d / Math.sqrt(v) : null
}

/** Função de distribuição normal padrão (Abramowitz e Stegun 26.2.17; erro < 7,5e-8). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z >= 0 ? 1 - p : p
}
