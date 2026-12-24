/**
 * Motor do teste adaptativo. Funções puras: recebem o estado e devolvem outro.
 * Não conhecem banco de dados, rede ou relógio.
 */
import { EXTENDED_FACTOR, MAX_INVALID, TOP_N, ruleFor } from './config'
import { eap, info, type Scored } from './irt'
import { DOMAINS, type Answer, type Catalog, type Domain, type EngineState, type Item, type InvalidReason, type Mode, type PublicItem, type Section, type StoredResponse, type View } from './types'

export class EngineError extends Error {}

export type ResponseRecord = {
  seq: number
  itemId: string
  domain: Domain
  answer: Answer
  correct: boolean
  valid: boolean
  invalidReason: InvalidReason | null
  rtMs: number
  thetaBefore: number
  thetaAfter: number
  seAfter: number
  params: { a: number; b: number; c: number; calibrated: boolean }
}

/** Gerador determinístico: mesma semente e mesmo passo, mesmo sorteio. */
export function random(seed: number, step: number): number {
  let t = (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0
  t = (t + 0x6d2b79f5) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const scored = (s: Section): Scored[] => s.responses.filter((r) => !r.bad).map((r) => ({ x: r.x, a: r.p[0], b: r.p[1], c: r.p[2] }))

export function createState(o: { mode: Mode; seed: number; age: number; extended: boolean; seen: string[]; bankVersion: string; now: number }): EngineState {
  return {
    v: 1, mode: o.mode, seed: o.seed >>> 0, age: o.age, extended: o.extended, bankVersion: o.bankVersion, startedAt: o.now, seen: o.seen, at: 0,
    sections: DOMAINS.map((domain) => ({ domain, responses: [], ms: 0, stop: null })), pending: null, blurs: 0,
  }
}

/** Próximo item: famílias menos usadas primeiro, depois informação de Fisher em θ, com sorteio entre os melhores. */
export function selectItem(state: EngineState, section: Section, cat: Catalog): Item | null {
  const used = new Set(section.responses.map((r) => r.i))
  const all = cat.byDomain[section.domain].filter((i) => i.active && !used.has(i.id))
  if (all.length === 0) return null
  const seen = new Set(state.seen)
  const fresh = all.filter((i) => !seen.has(i.id))
  const pool = fresh.length >= TOP_N ? fresh : all
  const count = new Map<string, number>()
  for (const r of section.responses) {
    const f = cat.items.get(r.i)?.family
    if (f) count.set(f, (count.get(f) ?? 0) + 1)
  }
  const least = Math.min(...pool.map((i) => count.get(i.family) ?? 0))
  const { theta } = eap(scored(section))
  const ranked = pool
    .filter((i) => (count.get(i.family) ?? 0) === least)
    .map((i) => ({ i, v: info(theta, i.params) }))
    .sort((x, y) => y.v - x.v || x.i.id.localeCompare(y.i.id))
    .slice(0, TOP_N)
  const step = state.sections.reduce((n, s) => n + s.responses.length, 0)
  return ranked[Math.floor(random(state.seed, step) * ranked.length)].i
}

function shouldStop(state: EngineState, s: Section): Section['stop'] {
  const rule = ruleFor(state.mode, s.domain)
  const n = s.responses.filter((r) => !r.bad).length
  if (s.responses.length - n >= MAX_INVALID) return 'interrupted'
  if (n >= rule.minItems && eap(scored(s)).se <= rule.seTarget) return 'precision'
  if (n >= rule.maxItems) return 'max_items'
  if (s.ms >= rule.minutes[s.domain] * 60_000 * (state.extended ? EXTENDED_FACTOR : 1)) return 'time'
  return null
}

function advance(state: EngineState, cat: Catalog, now: number): EngineState {
  const s = state.sections[state.at]
  const stop = shouldStop(state, s)
  const next = stop ? null : selectItem(state, s, cat)
  if (next) return { ...state, pending: { i: next.id, t: now } }
  const sections = state.sections.map((x, k) => (k === state.at ? { ...x, stop: stop ?? ('pool' as const) } : x))
  return { ...state, sections, at: state.at + 1, pending: null }
}

export function begin(state: EngineState, cat: Catalog, now: number): EngineState {
  if (state.at >= state.sections.length) throw new EngineError('A avaliação já terminou.')
  if (state.pending) throw new EngineError('A seção já começou.')
  return advance(state, cat, now)
}

export function grade(item: Item, answer: Answer): boolean {
  if (answer === null) return false
  if (Array.isArray(item.key)) return Array.isArray(answer) && answer.length === item.key.length && item.key.every((k, i) => k === answer[i])
  if (item.format === 'digits') return typeof answer === 'string' && answer.replace(/\D/g, '') === item.key
  return typeof answer === 'number' && answer === item.key
}

function record(state: EngineState, item: Item, r: StoredResponse, answer: Answer, elapsed: number, blurs: number) {
  const s = state.sections[state.at]
  const before = eap(scored(s))
  const updated: Section = { ...s, responses: [...s.responses, r], ms: s.ms + Math.min(elapsed, 300_000) }
  const after = eap(scored(updated))
  const next: EngineState = { ...state, sections: state.sections.map((x, k) => (k === state.at ? updated : x)), pending: null, blurs: state.blurs + blurs }
  const response: ResponseRecord = {
    seq: next.sections.reduce((n, x) => n + x.responses.length, 0), itemId: item.id, domain: item.domain, answer, correct: r.x === 1, valid: !r.bad, invalidReason: r.bad ?? null,
    rtMs: r.rt, thetaBefore: before.theta, thetaAfter: after.theta, seAfter: after.se, params: item.params,
  }
  return { next, response }
}

const pack = (i: Item): StoredResponse['p'] => [i.params.a, i.params.b, i.params.c, i.params.calibrated ? 1 : 0]

export function deadlineFor(state: EngineState, item: Item): number | null {
  return item.deadlineSeconds === null ? null : item.deadlineSeconds * (state.extended ? EXTENDED_FACTOR : 1)
}

export function answer(state: EngineState, cat: Catalog, a: { itemId: string; answer: Answer; rtMs: number; blurs: number }, now: number): { state: EngineState; response: ResponseRecord } {
  if (!state.pending || state.pending.i !== a.itemId) throw new EngineError('Esta questão não é a atual.')
  const item = cat.items.get(a.itemId)
  if (!item) throw new EngineError('Questão desconhecida.')
  const elapsed = Math.max(0, now - state.pending.t)
  // O tempo vem do navegador (não pune conexão lenta), mas não pode passar do que o servidor mediu.
  const rt = Math.round(Math.min(a.rtMs, elapsed))
  const limit = deadlineFor(state, item)
  let ok = grade(item, a.answer)
  let bad: InvalidReason | undefined
  if (limit !== null) {
    if (elapsed - rt > 10_000) bad = 'timing'
    if (rt > limit * 1000 + 250) ok = false
  }
  const { next, response } = record(state, item, { i: item.id, x: ok && !bad ? 1 : 0, ...(bad && { bad }), rt, p: pack(item) }, a.answer, elapsed, a.blurs)
  return { state: advance(next, cat, now), response }
}

/** Reabertura da página. Itens de memória e velocidade não podem ser reexibidos: são anulados e trocados. */
export function resume(state: EngineState, cat: Catalog, now: number): { state: EngineState; response: ResponseRecord | null } {
  if (!state.pending) return { state, response: null }
  const item = cat.items.get(state.pending.i)
  if (!item) throw new EngineError('Questão desconhecida.')
  if (item.domain !== 'MEM' && item.domain !== 'VEL') return { state: { ...state, pending: { ...state.pending, t: now } }, response: null }
  const { next, response } = record(state, item, { i: item.id, x: 0, bad: 'interrupted', rt: 0, p: pack(item) }, null, 0, 0)
  return { state: advance(next, cat, now), response }
}

export const isDone = (s: EngineState) => s.at >= s.sections.length

function publicItem(state: EngineState, item: Item): PublicItem {
  const c = item.content
  const content = state.extended && 'itemMs' in c ? { ...c, itemMs: c.itemMs * EXTENDED_FACTOR } : c
  return { id: item.id, format: item.format, content, deadlineSeconds: deadlineFor(state, item) }
}

export function view(state: EngineState, cat: Catalog): View {
  if (isDone(state)) return { phase: 'done' }
  const s = state.sections[state.at]
  const rule = ruleFor(state.mode, s.domain)
  const minutes = rule.minutes[s.domain] * (state.extended ? EXTENDED_FACTOR : 1)
  const base = { domain: s.domain, index: state.at, total: state.sections.length, maxItems: rule.maxItems }
  if (!state.pending) return { phase: 'intro', ...base, minutes }
  const item = cat.items.get(state.pending.i)
  if (!item) throw new EngineError('Questão desconhecida.')
  return { phase: 'item', ...base, item: publicItem(state, item), number: s.responses.filter((r) => !r.bad).length + 1, remainingSeconds: Math.max(0, Math.round(minutes * 60 - s.ms / 1000)) }
}
