export const DOMAINS = ['LOG', 'ABS', 'FLU', 'VER', 'QNT', 'VIS', 'MEM', 'VEL'] as const
export type Domain = (typeof DOMAINS)[number]
export type Mode = 'express' | 'complete' | 'advanced'
export type Fill = 'none' | 'gray' | 'solid' | 'paper'
export type Cube = [number, number, number]

export type Prim =
  | { s: 'circle' | 'square' | 'triangle' | 'plus' | 'star' | 'pentagon' | 'arrow' | 'line'; x: number; y: number; r: number; f: Fill; rot: number }
  | { s: 'poly' | 'crease'; pts: [number, number][]; f: Fill }
export type Figure = { k: 'prims'; p: Prim[]; sheet?: boolean; frame?: boolean } | { k: 'grid'; n: number; v: number[] }

export type Content =
  | { type: 'text'; stem: string; options: string[] | null; sequence?: number[] }
  | { type: 'matrix' | 'series'; cells: Figure[]; options: Figure[] }
  | { type: 'analogy'; pairs: [Figure, Figure][]; query: Figure; options: Figure[] }
  | { type: 'operators'; examples: { op: string; in: string[]; out: string[] }[]; query: { in: string[]; ops: string[] }; options: string[][] }
  | { type: 'rotation'; target: Cube[]; options: Cube[][] }
  | { type: 'projection'; target: Cube[]; view: 'top' | 'front' | 'right'; stem: string; options: Figure[] }
  | { type: 'folding'; steps: Figure[]; options: Figure[] }
  | { type: 'stack'; target: Cube[]; stem: string }
  | { type: 'digits'; sequence: number[]; mode: 'forward' | 'backward' | 'sorted'; itemMs: number }
  | { type: 'cells'; grid: number; sequence: number[]; mode: 'forward' | 'backward'; itemMs: number }
  | { type: 'updating'; frames: string[]; ask: string; itemMs: number }
  | { type: 'search'; targets: Figure[]; row: Figure[]; options: string[] }
  | { type: 'code'; table: { d: number; g: Figure }[]; probe: Figure; options: string[] }
  | { type: 'compare'; left: string; right: string; options: string[] }
  | { type: 'tally'; target: Figure; row: Figure[]; options: string[] }

export type Format = 'choice' | 'number' | 'digits' | 'cells'
export type Answer = number | string | number[] | null

/** O que o navegador recebe de um item. Nunca inclui gabarito, explicação, nível ou parâmetros. */
export type PublicItem = { id: string; format: Format; content: Content; deadlineSeconds: number | null }

export type Params = { a: number; b: number; c: number; calibrated: boolean }

export type Item = {
  id: string
  domain: Domain
  level: number
  family: string
  model: '2PL' | '3PL'
  format: Format
  content: Content
  key: number | string | number[]
  explanation: string
  expectedSeconds: number
  deadlineSeconds: number | null
  params: Params
  active: boolean
}

export type NormScale = { mean: number; sd: number }
export type Norm = { id: number; mode: Mode; ageMin: number; ageMax: number; n: number; scales: Record<string, NormScale>; calibrationId: string }
export type Catalog = { bankVersion: string; items: Map<string, Item>; byDomain: Record<Domain, Item[]>; norms: Norm[] }

export type InvalidReason = 'interrupted' | 'timing'
export type StoredResponse = {
  i: string
  x: 0 | 1
  /** motivo de anulação; ausente = resposta válida */
  bad?: InvalidReason
  rt: number
  p: [a: number, b: number, c: number, calibrated: 0 | 1]
}
export type StopReason = 'precision' | 'max_items' | 'time' | 'pool' | 'interrupted'
export type Section = { domain: Domain; responses: StoredResponse[]; ms: number; stop: StopReason | null }

export type EngineState = {
  v: 1
  mode: Mode
  seed: number
  age: number
  extended: boolean
  bankVersion: string
  startedAt: number
  /** itens vistos em avaliações anteriores */
  seen: string[]
  at: number
  sections: Section[]
  pending: { i: string; t: number } | null
  blurs: number
}

export type View =
  | { phase: 'intro'; domain: Domain; index: number; total: number; maxItems: number; minutes: number }
  | { phase: 'item'; domain: Domain; index: number; total: number; item: PublicItem; number: number; maxItems: number; remainingSeconds: number; notice?: 'replaced' }
  | { phase: 'done' }

export type Action = { type: 'begin' } | { type: 'resume' } | { type: 'answer'; itemId: string; answer: Answer; rtMs: number; blurs: number }

export type DomainReport = {
  domain: Domain
  theta: number
  se: number
  lo: number
  hi: number
  items: number
  invalid: number
  stop: StopReason
  /** comparação com a média dos demais domínios da mesma pessoa */
  relative: 'above' | 'below' | 'similar'
  /** só em velocidade: respostas certas por minuto de resposta */
  correctPerMinute?: number
  index?: { score: number; lo: number; hi: number }
}
export type NormGap = 'provisional_items' | 'no_norm' | 'incomplete' | 'low_precision' | 'inconsistent' | 'extended_time'
export type Report = {
  schema: 1
  kind: 'experimental' | 'normed'
  mode: Mode
  createdAt: string
  bankVersion: string
  age: number
  extended: boolean
  minutes: number
  domains: DomainReport[]
  global: { theta: number; se: number; lo: number; hi: number }
  iq: { score: number; lo: number; hi: number; percentile: number; percentileLo: number; percentileHi: number; normN: number; ageMin: number; ageMax: number } | null
  gaps: NormGap[]
  calibratedShare: number
  consistency: { lz: number | null; rapidShare: number; blurs: number; invalid: number; flags: ('lz' | 'rapid' | 'blur' | 'invalid')[]; verdict: 'ok' | 'caution' | 'invalid' }
}
