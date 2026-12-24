import { LIMITS } from './config'
import { eap, lz, normalCdf } from './irt'
import { scored } from './session'
import type { Catalog, DomainReport, EngineState, Norm, NormGap, Report } from './types'

const Z95 = 1.959964

export function findNorm(norms: Norm[], mode: string, age: number): Norm | null {
  return norms.find((n) => n.mode === mode && n.n >= LIMITS.minNormN && age >= n.ageMin && age <= n.ageMax) ?? null
}

/**
 * Relatório final. O QI só é calculado se TODAS as condições de docs/PSICOMETRIA.md, seção 7,
 * forem satisfeitas; `gaps` lista as que faltam.
 */
export function buildReport(state: EngineState, cat: Catalog, now: number): Report {
  const est = state.sections.map((s) => ({ s, e: eap(scored(s)), r: scored(s) }))
  const k = est.length
  const theta = est.reduce((t, x) => t + x.e.theta, 0) / k
  const se = Math.sqrt(est.reduce((t, x) => t + x.e.se ** 2, 0)) / k
  const global = { theta, se, lo: theta - Z95 * se, hi: theta + Z95 * se }

  // ---- consistência
  const all = state.sections.flatMap((s) => s.responses)
  const valid = all.filter((r) => !r.bad)
  const invalid = all.length - valid.length
  const timed = valid.filter((r) => !['MEM', 'VEL'].includes(cat.items.get(r.i)?.domain ?? 'MEM'))
  const rapid = timed.filter((r) => r.rt < Math.max(1000, 100 * (cat.items.get(r.i)?.expectedSeconds ?? 0))).length
  const rapidShare = timed.length ? rapid / timed.length : 0
  const fit = valid.length >= LIMITS.lzMinItems ? lz(est.map((x) => ({ theta: x.e.theta, responses: x.r }))) : null
  const flags: Report['consistency']['flags'] = []
  if (fit !== null && fit < LIMITS.lz) flags.push('lz')
  if (rapidShare > LIMITS.rapidShare) flags.push('rapid')
  if (state.blurs > LIMITS.blurs) flags.push('blur')
  if (invalid > LIMITS.invalid) flags.push('invalid')
  const verdict = rapidShare > LIMITS.rapidInvalid || flags.length >= 3 ? 'invalid' : flags.length ? 'caution' : 'ok'

  // ---- condições para QI
  const calibrated = valid.filter((r) => r.p[3] === 1).length
  const norm = findNorm(cat.norms, state.mode, state.age)
  const gaps: NormGap[] = []
  if (calibrated < valid.length || valid.length === 0) gaps.push('provisional_items')
  if (!norm) gaps.push('no_norm')
  if (est.some((x) => x.r.length === 0 || x.s.stop === null || x.s.stop === 'interrupted')) gaps.push('incomplete')
  if (state.extended) gaps.push('extended_time')
  if (verdict === 'invalid') gaps.push('inconsistent')
  const seIq = norm ? (15 * se) / norm.scales.global.sd : Infinity
  if (norm && seIq > LIMITS.iqSe) gaps.push('low_precision')
  const normed = gaps.length === 0 && norm !== null

  const toIndex = (t: number, scale: { mean: number; sd: number }) => 100 + (15 * (t - scale.mean)) / scale.sd
  const pct = (score: number) => Math.min(99.9, Math.max(0.1, 100 * normalCdf((score - 100) / 15)))
  const domains: DomainReport[] = est.map(({ s, e, r }, i) => {
    const others = est.filter((_, j) => j !== i)
    const diff = e.theta - others.reduce((t, x) => t + x.e.theta, 0) / (k - 1)
    const seDiff = Math.sqrt(e.se ** 2 + others.reduce((t, x) => t + x.e.se ** 2, 0) / (k - 1) ** 2)
    // Bonferroni para 8 comparações: z = 2,73
    const relative = Math.abs(diff) <= 2.73 * seDiff ? 'similar' : diff > 0 ? 'above' : 'below'
    const out: DomainReport = { domain: s.domain, ...e, items: r.length, invalid: s.responses.length - r.length, stop: s.stop ?? 'interrupted', relative }
    if (s.domain === 'VEL') {
      const ok = s.responses.filter((x) => !x.bad)
      const ms = ok.reduce((t, x) => t + x.rt, 0)
      if (ms > 0) out.correctPerMinute = ok.filter((x) => x.x).length / (ms / 60_000)
    }
    const scale = normed ? norm.scales[s.domain] : undefined
    if (scale) {
      const c = toIndex(e.theta, scale)
      const d = (Z95 * 15 * e.se) / scale.sd
      out.index = { score: Math.round(c), lo: Math.round(c - d), hi: Math.round(c + d) }
    }
    return out
  })

  let iq: Report['iq'] = null
  if (normed) {
    const c = toIndex(theta, norm.scales.global)
    const [lo, hi] = [c - Z95 * seIq, c + Z95 * seIq]
    iq = { score: Math.round(c), lo: Math.round(lo), hi: Math.round(hi), percentile: pct(c), percentileLo: pct(lo), percentileHi: pct(hi), normN: norm.n, ageMin: norm.ageMin, ageMax: norm.ageMax }
  }
  return {
    schema: 1, kind: normed ? 'normed' : 'experimental', mode: state.mode, createdAt: new Date(now).toISOString(), bankVersion: state.bankVersion, age: state.age, extended: state.extended,
    minutes: Math.round(state.sections.reduce((t, s) => t + s.ms, 0) / 6000) / 10, domains, global, iq, gaps, calibratedShare: valid.length ? calibrated / valid.length : 0,
    consistency: { lz: fit, rapidShare, blurs: state.blurs, invalid, flags, verdict },
  }
}
