import { describe, expect, it } from 'vitest'
import fixtures from '../fixtures/irt.json'
import { buildCatalog, BANK_VERSION, type ParamRow } from '@/lib/engine/catalog'
import { LIMITS, MODES, ruleFor, TOP_N } from '@/lib/engine/config'
import { eap, info, lz, normalCdf, prob, type Scored } from '@/lib/engine/irt'
import { buildReport } from '@/lib/engine/report'
import { answer, begin, createState, grade, isDone, random, resume, scored, selectItem, view } from '@/lib/engine/session'
import type { Answer, Catalog, EngineState, Item, Mode, Norm } from '@/lib/engine/types'

const cat = buildCatalog()
const start = (o: Partial<Parameters<typeof createState>[0]> = {}) => createState({ mode: 'express', seed: 42, age: 30, extended: false, seen: [], bankVersion: BANK_VERSION, now: 0, ...o })
const wrong = (i: Item): Answer => (typeof i.key === 'number' ? i.key + 1 : null)

function play(state: EngineState, c: Catalog, decide: (i: Item, n: number) => { ok: boolean; rt?: number; delay?: number }) {
  let s = state
  let now = 0
  let n = 0
  const served: string[] = []
  while (!isDone(s)) {
    if (!s.pending) { s = begin(s, c, now); continue }
    const i = c.items.get(s.pending.i)!
    served.push(i.id)
    const d = decide(i, n++)
    const rt = d.rt ?? Math.min(i.expectedSeconds, 4) * 1000
    now += rt + (d.delay ?? 100)
    s = answer(s, c, { itemId: i.id, answer: d.ok ? i.key : wrong(i), rtMs: rt, blurs: 0 }, now).state
  }
  return { s, now, served }
}

describe('TRI', () => {
  it('reproduz a implementação de referência em Python', () => {
    for (const f of fixtures) {
      const rs = f.a.map((a, i) => ({ a, b: f.b[i], c: f.c[i], x: f.x[i] })) as Scored[]
      const e = eap(rs)
      expect(e.theta).toBeCloseTo(f.theta, 9)
      expect(e.se).toBeCloseTo(f.se, 9)
      expect(e.lo).toBeCloseTo(f.lo, 9)
      expect(e.hi).toBeCloseTo(f.hi, 9)
      expect(lz([{ theta: e.theta, responses: rs }])).toBeCloseTo(f.lz, 8)
      expect(rs.reduce((s, r) => s + info(e.theta, r), 0)).toBeCloseTo(f.info, 9)
    }
  })
  it('sem respostas devolve a distribuição a priori', () => {
    const e = eap([])
    expect(e.theta).toBeCloseTo(0, 10)
    expect(e.se).toBeCloseTo(1, 3)
  })
  it('normal acumulada', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6)
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 6)
    expect(normalCdf(-1)).toBeCloseTo(0.158655, 5)
  })
})

describe('seleção e adaptação', () => {
  it('escolhe um dos itens mais informativos da família menos usada', () => {
    const s = start({ mode: 'advanced' })
    const sec = s.sections[1]
    const chosen = selectItem(s, sec, cat)!
    const same = cat.byDomain.ABS.map((i) => info(0, i.params)).sort((a, b) => b - a)
    expect(info(0, chosen.params)).toBeGreaterThanOrEqual(same[TOP_N - 1])
  })
  it('a dificuldade sobe com acertos e desce com erros', () => {
    const b = (ok: boolean) => {
      const { s } = play(start({ mode: 'complete' }), cat, () => ({ ok }))
      return s.sections.filter((x) => x.domain !== 'VEL').map((x) => x.responses.at(-1)!.p[1])
    }
    expect(Math.min(...b(true))).toBeGreaterThan(1)
    expect(Math.max(...b(false))).toBeLessThan(-0.8)
  })
  it('não repete itens, equilibra famílias e é reproduzível pela semente', () => {
    const run = (seed: number) => play(start({ mode: 'advanced', seed }), cat, (_, n) => ({ ok: random(1, n) < 0.6 }))
    const a = run(5)
    expect(new Set(a.served).size).toBe(a.served.length)
    expect(run(5).served).toEqual(a.served)
    expect(run(6).served).not.toEqual(a.served)
    const fam = a.s.sections[2].responses.map((r) => cat.items.get(r.i)!.family)
    const c = [...new Set(fam)].map((f) => fam.filter((x) => x === f).length)
    expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1)
  })
  it('evita itens já vistos e itens fora de uso', () => {
    const seen = cat.byDomain.LOG.slice(0, 40).map((i) => i.id)
    const { s } = play(start({ mode: 'complete', seen }), cat, () => ({ ok: true }))
    expect(s.sections[0].responses.filter((r) => seen.includes(r.i)).length).toBeLessThanOrEqual(5)
    const c = buildCatalog()
    c.byDomain.LOG.slice(5).forEach((i) => { i.active = false })
    const r = play(start({ mode: 'complete' }), c, () => ({ ok: true })).s.sections[0]
    expect(r.responses).toHaveLength(5)
    expect(r.stop).toBe('pool')
  })
})

describe('encerramento', () => {
  it.each(Object.keys(MODES) as Mode[])('%s respeita mínimo e máximo de itens', (mode) => {
    const { s } = play(start({ mode }), cat, (_, n) => ({ ok: n % 2 === 0 }))
    for (const x of s.sections) {
      const rule = ruleFor(mode, x.domain)
      expect(x.responses.length).toBeGreaterThanOrEqual(rule.minItems)
      expect(x.responses.length).toBeLessThanOrEqual(rule.maxItems)
      if (x.stop === 'precision') expect(eap(scored(x)).se).toBeLessThanOrEqual(rule.seTarget)
    }
  })
  it('para quando a precisão é suficiente', () => {
    const c = buildCatalog()
    c.items.forEach((i) => { i.params = { ...i.params, a: 3, c: 0 } })
    const { s } = play(start({ mode: 'advanced' }), c, (_, n) => ({ ok: n % 2 === 0 }))
    expect(s.sections.every((x) => x.stop === 'precision')).toBe(true)
  })
  it('para quando o tempo da seção acaba', () => {
    const { s } = play(start({ mode: 'complete' }), cat, (i) => ({ ok: true, rt: i.domain === 'VER' ? 200_000 : 2000 }))
    expect(s.sections[3].stop).toBe('time')
    expect(s.sections[3].responses).toHaveLength(2)
  })
})

describe('correção e tempo', () => {
  const pend = (domain: Item['domain']) => {
    let s = start()
    let now = 0
    while (s.sections[s.at].domain !== domain || !s.pending) {
      if (!s.pending) s = begin(s, cat, now)
      else { now += 3000; s = answer(s, cat, { itemId: s.pending.i, answer: null, rtMs: 2000, blurs: 0 }, now).state }
    }
    return { s, now, item: cat.items.get(s.pending!.i)! }
  }
  it('corrige todos os 400 itens com o próprio gabarito e reprova respostas erradas', () => {
    for (const i of cat.items.values()) {
      expect(grade(i, i.key)).toBe(true)
      expect(grade(i, wrong(i))).toBe(false)
      expect(grade(i, null)).toBe(false)
    }
  })
  it('em velocidade, acerto fora do prazo conta como erro', () => {
    const { s, now, item } = pend('VEL')
    const late = item.deadlineSeconds! * 1000 + 600
    expect(answer(s, cat, { itemId: item.id, answer: item.key, rtMs: late, blurs: 0 }, now + late + 50).response.correct).toBe(false)
    expect(answer(s, cat, { itemId: item.id, answer: item.key, rtMs: 1500, blurs: 0 }, now + 1550).response.correct).toBe(true)
  })
  it('fora de velocidade, demorar não muda a correção', () => {
    const { s, now, item } = pend('QNT')
    const r = (rt: number) => answer(s, cat, { itemId: item.id, answer: item.key, rtMs: rt, blurs: 0 }, now + rt).response
    expect(r(200_000)).toMatchObject({ correct: true, thetaAfter: r(3000).thetaAfter })
  })
  it('tempo implausível anula o item de velocidade em vez de puni-lo', () => {
    const { s, now, item } = pend('VEL')
    const r = answer(s, cat, { itemId: item.id, answer: item.key, rtMs: 900, blurs: 0 }, now + 60_000).response
    expect(r).toMatchObject({ valid: false, invalidReason: 'timing' })
    expect(r.thetaAfter).toBe(r.thetaBefore)
  })
  it('recarregar anula e troca itens de memória e velocidade; nos demais, reexibe', () => {
    const m = pend('MEM')
    const r = resume(m.s, cat, m.now)
    expect(r.response).toMatchObject({ valid: false, invalidReason: 'interrupted' })
    expect(r.state.pending!.i).not.toBe(m.item.id)
    const l = pend('LOG')
    expect(resume(l.s, cat, l.now + 5).state.pending!.i).toBe(l.item.id)
  })
  it('recusa resposta a item que não é o atual', () => {
    const { s, now } = pend('LOG')
    expect(() => answer(s, cat, { itemId: 'VEL-1-01', answer: 0, rtMs: 1, blurs: 0 }, now)).toThrow('não é a atual')
  })
})

describe('sigilo do gabarito', () => {
  it('a visão pública não traz gabarito, explicação, nível, família nem parâmetros', () => {
    let s = start({ mode: 'advanced' })
    let now = 0
    while (!isDone(s)) {
      if (!s.pending) { s = begin(s, cat, now); continue }
      const v = view(s, cat)
      if (v.phase !== 'item') throw new Error()
      expect(Object.keys(v.item).sort()).toEqual(['content', 'deadlineSeconds', 'format', 'id'])
      expect(JSON.stringify(v)).not.toMatch(/"(key|explanation|spec|params|level|family|theta|heights|holes|folds)"/)
      now += 3000
      s = answer(s, cat, { itemId: s.pending.i, answer: 0, rtMs: 2000, blurs: 0 }, now).state
    }
    expect(view(s, cat)).toEqual({ phase: 'done' })
  })
})

// ---------------------------------------------------------------- QI (parâmetros e norma FICTÍCIOS, só para teste)
const rows = (): ParamRow[] => [...cat.items.values()].map((i) => [i.id, 1.5, i.params.b, i.params.c, 'calibrated', 'active'])
const scale = { mean: 0, sd: 0.75 }
const norm = (o: Partial<Norm> = {}): Norm => ({ id: 1, mode: 'complete', ageMin: 25, ageMax: 34, n: 300, calibrationId: 'x', scales: Object.fromEntries(['global', 'LOG', 'ABS', 'FLU', 'VER', 'QNT', 'VIS', 'MEM', 'VEL'].map((d) => [d, scale])), ...o })
/** responde conforme o modelo, para não acionar lz */
const honest = (theta: number, seed = 9) => (i: Item, n: number) => ({ ok: random(seed, n) < prob(theta, i.params), rt: i.domain === 'VEL' ? 2000 : i.expectedSeconds * 1000 })

describe('quando o QI pode aparecer', () => {
  const run = (o: { rows?: ParamRow[]; norms?: Norm[]; state?: Partial<Parameters<typeof createState>[0]>; decide?: Parameters<typeof play>[2] }) => {
    const c = buildCatalog(o.rows ?? rows(), o.norms ?? [norm()])
    const { s, now } = play(start({ mode: 'complete', ...o.state }), c, o.decide ?? honest(0.5))
    return buildReport(s, c, now)
  }
  it('banco atual, sem calibração: nunca', () => {
    const { s, now } = play(start({ mode: 'advanced' }), cat, honest(1))
    const r = buildReport(s, cat, now)
    expect(r).toMatchObject({ kind: 'experimental', iq: null, calibratedShare: 0 })
    expect(r.gaps).toEqual(expect.arrayContaining(['provisional_items', 'no_norm']))
    expect(r.domains.every((d) => d.index === undefined)).toBe(true)
  })
  it('todas as condições satisfeitas: média 100, DP 15 e IC de 95%', () => {
    const r = run({})
    expect(r.gaps).toEqual([])
    const z = r.global.theta / 0.75
    expect(r.iq!.score).toBe(Math.round(100 + 15 * z))
    expect(r.iq!.percentile).toBeCloseTo(100 * normalCdf(z), 6)
    expect(r.iq!.hi - r.iq!.lo).toBeCloseTo((2 * 1.96 * 15 * r.global.se) / 0.75, -0.5)
    expect((15 * r.global.se) / 0.75).toBeLessThanOrEqual(LIMITS.iqSe)
  })
  it('um único item provisório respondido basta para impedir', () => {
    const first = play(start({ mode: 'complete' }), buildCatalog(rows()), honest(0.5)).served[0]
    const r = run({ rows: rows().map((x) => (x[0] === first ? [x[0], x[1], x[2], x[3], 'provisional', 'active'] : x)) })
    expect(r).toMatchObject({ kind: 'experimental', iq: null, gaps: ['provisional_items'] })
  })
  it.each([
    ['norma com amostra insuficiente', { norms: [norm({ n: 199 })] }, 'no_norm'],
    ['idade fora da faixa', { state: { age: 40 } }, 'no_norm'],
    ['norma de outra modalidade', { norms: [norm({ mode: 'advanced' })] }, 'no_norm'],
    ['tempo ampliado', { state: { extended: true } }, 'extended_time'],
    ['respostas rápidas demais', { decide: (i: Item, n: number) => ({ ...honest(0.5)(i, n), rt: 300 }) }, 'inconsistent'],
    ['precisão insuficiente', { state: { mode: 'express' as Mode }, norms: [norm({ mode: 'express' })] }, 'low_precision'],
  ])('%s impede', (_, o, gap) => {
    const r = run(o)
    expect(r.gaps).toContain(gap)
    expect(r.iq).toBeNull()
  })
})
