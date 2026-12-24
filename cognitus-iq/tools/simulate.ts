/**
 * Simula o teste adaptativo com o MESMO motor que atende as pessoas e escreve docs/SIMULACAO.md.
 * Respondentes virtuais seguem o modelo com os parâmetros provisórios. Isso avalia o algoritmo,
 * não os itens: nada aqui é evidência de validade.
 */
import { writeFileSync } from 'node:fs'
import { buildCatalog, BANK_VERSION } from '../src/lib/engine/catalog'
import { MODES } from '../src/lib/engine/config'
import { prob } from '../src/lib/engine/irt'
import { buildReport } from '../src/lib/engine/report'
import { answer, begin, createState, isDone, random } from '../src/lib/engine/session'
import { DOMAINS, type Mode } from '../src/lib/engine/types'

const cat = buildCatalog()
const N = Number(process.argv[2] ?? 1000)
const INTRO_SECONDS = 25 // instruções e exemplo, por seção
const f = (x: number, d = 2) => x.toFixed(d).replace('.', ',')

let draw = 0
const u = () => random(20261224, draw++)
const normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u())

const lines = [
  '# Simulação do teste adaptativo', '', `Gerado por \`pnpm simulate\`. ${N} respondentes virtuais por modalidade, banco \`${BANK_VERSION}\`.`, '',
  '> **Dados simulados.** Os respondentes seguem exatamente o modelo com os parâmetros provisórios. A simulação avalia o algoritmo (viés, precisão, cobertura, exposição, duração). Não é evidência de confiabilidade ou validade com pessoas.', '',
  'Habilidades: fator comum e específicos com correlação 0,5 entre domínios. Tempo por questão: log-normal em torno do tempo esperado (DP 0,4), mais 25 s de instrução por seção.', '',
  '| Modalidade | Duração mediana (P10 a P90) | Itens | EP médio por domínio | EP global | Viés | REQM | Cobertura do IC 95% | r com o valor verdadeiro (domínio / global) |', '|---|---|---|---|---|---|---|---|---|',
]
const detail: string[] = []

const corr = (a: number[], b: number[]) => {
  const m = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length
  const [ma, mb] = [m(a), m(b)]
  let ab = 0, aa = 0, bb = 0
  a.forEach((v, i) => { ab += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2 })
  return ab / Math.sqrt(aa * bb)
}
const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length
const q = (x: number[], p: number) => [...x].sort((a, b) => a - b)[Math.floor(p * (x.length - 1))]

for (const mode of Object.keys(MODES) as Mode[]) {
  const time: number[] = [], items: number[] = [], se: number[] = [], gse: number[] = [], err: number[] = [], T: number[] = [], E: number[] = [], GT: number[] = [], GE: number[] = []
  let cover = 0
  const expo = new Map<string, number>()
  const stops: Record<string, number> = {}
  const flags = { lz: 0 }
  for (let k = 0; k < N; k++) {
    const g = normal()
    const th = Object.fromEntries(DOMAINS.map((d) => [d, Math.SQRT1_2 * g + Math.SQRT1_2 * normal()]))
    let now = 0
    let s = createState({ mode, seed: k * 7919 + 13, age: 30, extended: false, seen: [], bankVersion: BANK_VERSION, now })
    while (!isDone(s)) {
      if (!s.pending) { now += INTRO_SECONDS * 1000; s = begin(s, cat, now); continue }
      const it = cat.items.get(s.pending.i)!
      expo.set(it.id, (expo.get(it.id) ?? 0) + 1)
      const ok = u() < prob(th[it.domain], it.params)
      const rt = Math.min(it.expectedSeconds * Math.exp(0.4 * normal()), it.deadlineSeconds ?? Infinity) * 1000
      now += rt + 600
      const wrong = typeof it.key === 'number' ? it.key + 1 : null
      s = answer(s, cat, { itemId: it.id, answer: ok ? it.key : wrong, rtMs: rt, blurs: 0 }, now).state
    }
    const r = buildReport(s, cat, now)
    time.push(now / 60000)
    items.push(s.sections.reduce((n, x) => n + x.responses.length, 0))
    for (const d of r.domains) {
      const t = th[d.domain]
      se.push(d.se); err.push(d.theta - t); T.push(t); E.push(d.theta)
      if (t >= d.lo && t <= d.hi) cover++
      stops[d.stop] = (stops[d.stop] ?? 0) + 1
    }
    gse.push(r.global.se); GT.push(mean(Object.values(th))); GE.push(r.global.theta)
    if (r.consistency.flags.includes('lz')) flags.lz++
  }
  lines.push(`| ${MODES[mode].label} | ${f(q(time, 0.5), 0)} min (${f(q(time, 0.1), 0)} a ${f(q(time, 0.9), 0)}) | ${f(mean(items), 0)} | ${f(mean(se))} | ${f(mean(gse))} | ${f(mean(err))} | ${f(Math.sqrt(mean(err.map((e) => e * e))))} | ${f((100 * cover) / err.length, 1)}% | ${f(corr(T, E))} / ${f(corr(GT, GE))} |`)
  const ex = [...cat.items.keys()].map((i) => (expo.get(i) ?? 0) / N)
  detail.push(`- **${MODES[mode].label}**: encerramento por ${Object.entries(stops).map(([a, b]) => `${{ precision: 'precisão', max_items: 'máximo de itens', time: 'tempo', pool: 'banco esgotado', interrupted: 'interrupção' }[a]} ${f((100 * b) / err.length, 0)}%`).join(', ')}. Item mais exposto: ${f(100 * Math.max(...ex), 0)}% das sessões; ${ex.filter((x) => x === 0).length} itens nunca usados. Sinalização indevida por lz: ${f((100 * flags.lz) / N, 1)}%.`)
}
writeFileSync(new URL('../docs/SIMULACAO.md', import.meta.url), [...lines, '', '## Encerramento e exposição', '', ...detail, ''].join('\n'))
console.log([...lines, ...detail].join('\n'))
