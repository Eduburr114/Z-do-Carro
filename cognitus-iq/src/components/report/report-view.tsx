'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useState } from 'react'
import { UncertaintyCurve } from '@/components/uncertainty-curve'
import { DOMAIN_INFO, LIMITS, MODES } from '@/lib/engine/config'
import type { Report } from '@/lib/engine/types'
import { FLAGS, GAPS, LEVEL_NAMES, LIMITS_TEXT, VERDICT, level, num } from './text'

const DomainChart = dynamic(() => import('./domain-chart').then((m) => m.DomainChart), { ssr: false, loading: () => <div className="h-96" /> })

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function Global({ r }: { r: Report }) {
  if (r.iq) {
    const { iq } = r
    const sd = (iq.hi - iq.lo) / 3.92
    const xs = Array.from({ length: 181 }, (_, i) => 55 + i / 2)
    return (
      <>
        <p className="text-5xl font-semibold tabular-nums sm:text-6xl">QI {iq.score}</p>
        <p className="mt-3 text-lg">Intervalo de confiança de 95%: {iq.lo} a {iq.hi}. Percentil {num(iq.percentile)} (entre {num(iq.percentileLo)} e {num(iq.percentileHi)}).</p>
        <p className="mt-1 text-muted">Comparação com {iq.normN} pessoas de {iq.ageMin} a {iq.ageMax} anos.</p>
        <UncertaintyCurve className="mt-4 w-full max-w-2xl" xs={xs} ys={xs.map((x) => Math.exp(-0.5 * ((x - iq.score) / sd) ** 2))} lo={Math.max(55, iq.lo)} hi={Math.min(145, iq.hi)} mid={iq.score} ticks={[55, 70, 85, 100, 115, 130, 145].map((x) => ({ x, text: String(x) }))} label={`QI ${iq.score}, entre ${iq.lo} e ${iq.hi}`} />
      </>
    )
  }
  const g = r.global
  const [mid, lo, hi] = [level(g.theta), level(g.lo), level(g.hi)]
  const xs = Array.from({ length: 241 }, (_, i) => i / 40)
  const dens = xs.map((x) => Math.exp(-0.5 * ((x - 3 - g.theta) / g.se) ** 2))
  const total = dens.reduce((a, b) => a + b, 0)
  return (
    <>
      <p className="max-w-2xl text-2xl font-semibold leading-snug sm:text-3xl">
        No conjunto, você alcançou o nível {num(mid)} de dificuldade, com margem de {num(lo)} a {num(hi)}.
      </p>
      <UncertaintyCurve className="mt-5 w-full max-w-2xl" xs={xs} ys={dens.map((d) => d / total)} lo={lo} hi={hi} mid={mid} ticks={LEVEL_NAMES.map((_, i) => ({ x: i + 1, text: String(i + 1) }))} label={`Nível ${num(mid)}, entre ${num(lo)} e ${num(hi)}, numa escala em que 1 é básico e 5 é extremamente complexo.`} />
      <p className="mt-2 max-w-2xl text-muted">
        A escala é a das questões do teste: {LEVEL_NAMES.map((n, i) => `${i + 1} é ${n}`).join(', ')}. O valor é o nível em que você acertaria cerca de metade das questões, descontados os acertos por chute. Ele não compara você com outras pessoas.
      </p>
    </>
  )
}

export function ReportView({ report: r, signedIn }: { report: Report; signedIn: boolean }) {
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'error'>('idle')
  const normed = r.kind === 'normed'
  const day = r.createdAt.slice(0, 10)
  const above = r.domains.filter((d) => d.relative === 'above')
  const below = r.domains.filter((d) => d.relative === 'below')
  const names = (l: typeof above) => l.map((d) => DOMAIN_INFO[d.domain].name.toLowerCase()).join(', ')
  const savePdf = async () => {
    setPdf('busy')
    try {
      const { reportPdf } = await import('./report-pdf')
      download(await reportPdf(r), `cognitus-iq-${day}.pdf`)
      setPdf('idle')
    } catch (e) {
      console.error(e)
      setPdf('error')
    }
  }
  const h2 = 'text-2xl'
  return (
    <div className="appear space-y-14">
      <header>
        <h1 className="text-3xl sm:text-4xl">{normed ? 'Seu resultado' : 'Seu resultado experimental'}</h1>
        <p className="mt-2 text-muted">Modalidade {MODES[r.mode].label.toLowerCase()}, {new Date(r.createdAt).toLocaleDateString('pt-BR', { dateStyle: 'long' })}, {num(r.minutes, 0)} minutos de resposta{r.extended ? ', com tempo ampliado' : ''}.</p>
        {!normed && (
          <p className="mt-5 max-w-3xl rounded-lg border-l-[6px] border-band bg-surface px-5 py-4 text-lg">
            <strong>Não validado.</strong> Este número não é um QI nem um percentil. O teste ainda não foi calibrado com uma amostra da população.
          </p>
        )}
        {r.consistency.verdict === 'invalid' && <p role="alert" className="mt-4 max-w-3xl rounded-lg border border-bad px-5 py-4 text-lg">{VERDICT.invalid}</p>}
      </header>

      <section aria-label="Resultado global"><Global r={r} /></section>

      <section>
        <h2 className={h2}>Por domínio</h2>
        <p className="mt-2 max-w-2xl text-muted">O ponto é a estimativa e a faixa é o intervalo de 95%. Faixas que se sobrepõem muito não indicam diferença entre domínios.</p>
        <div className="mt-4"><DomainChart domains={r.domains} normed={normed} /></div>
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-accent">Ver em tabela</summary>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de resultados por domínio">
            <table className="w-full min-w-[36rem] text-left tabular-nums">
              <thead><tr className="border-b border-ink">{['Domínio', normed ? 'Índice' : 'Nível', 'Intervalo de 95%', 'Questões', 'Encerrada por'].map((t) => <th key={t} className="py-2 pr-4 font-semibold">{t}</th>)}</tr></thead>
              <tbody>
                {r.domains.map((d) => (
                  <tr key={d.domain} className="border-b border-line">
                    <th scope="row" className="py-2 pr-4 font-normal">{DOMAIN_INFO[d.domain].name}</th>
                    <td className="py-2 pr-4 font-semibold">{d.index ? d.index.score : num(level(d.theta))}</td>
                    <td className="py-2 pr-4">{d.index ? `${d.index.lo} a ${d.index.hi}` : `${num(level(d.lo))} a ${num(level(d.hi))}`}</td>
                    <td className="py-2 pr-4">{d.items}{d.invalid ? ` (${d.invalid} anuladas)` : ''}</td>
                    <td className="py-2 pr-4">{{ precision: 'precisão atingida', max_items: 'limite de questões', time: 'tempo', pool: 'fim das questões', interrupted: 'interrupções' }[d.stop]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section>
        <h2 className={h2}>Forças e dificuldades</h2>
        <div className="mt-3 max-w-2xl space-y-2 text-lg">
          {above.length + below.length === 0 && <p>Nenhum domínio se destacou dos demais além da margem de erro. As diferenças que aparecem no gráfico podem ser acaso.</p>}
          {above.length > 0 && <p>Acima da média dos seus outros domínios: <strong>{names(above)}</strong>.</p>}
          {below.length > 0 && <p>Abaixo da média dos seus outros domínios: <strong>{names(below)}</strong>.</p>}
          {!normed && above.length + below.length > 0 && <p className="text-base text-muted">Leitura exploratória: com dificuldades ainda provisórias, um domínio pode parecer mais forte só porque as questões dele são mais fáceis do que se supôs.</p>}
          <p className="text-base text-muted">A comparação é com você mesmo, não com outras pessoas.</p>
        </div>
      </section>

      <section>
        <h2 className={h2}>Consistência das respostas</h2>
        <p className="mt-3 max-w-2xl text-lg">{VERDICT[r.consistency.verdict]}</p>
        {r.consistency.flags.length > 0 && <ul className="mt-2 max-w-2xl list-disc space-y-1 pl-5">{r.consistency.flags.map((f) => <li key={f}>{FLAGS[f]}</li>)}</ul>}
        <dl className="mt-4 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          {[
            ['Ajuste do padrão (lz)', r.consistency.lz === null ? 'poucas questões' : num(r.consistency.lz, 2), `alerta abaixo de ${num(LIMITS.lz, 2)}`],
            ['Respostas rápidas demais', `${num(r.consistency.rapidShare * 100, 0)}%`, `alerta acima de ${LIMITS.rapidShare * 100}%`],
            ['Saídas da página', String(r.consistency.blurs), `alerta acima de ${LIMITS.blurs}`],
            ['Questões anuladas', String(r.consistency.invalid), `alerta acima de ${LIMITS.invalid}`],
          ].map(([t, v, n]) => <div key={t}><dt className="text-muted">{t}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd><dd className="text-[0.95rem] text-muted">{n}</dd></div>)}
        </dl>
      </section>

      {r.gaps.length > 0 && (
        <section>
          <h2 className={h2}>Por que não há QI neste relatório</h2>
          <p className="mt-2 max-w-2xl">QI é uma comparação com a população. Ela só faz sentido quando todas estas condições forem atendidas:</p>
          <ul className="mt-3 max-w-2xl list-disc space-y-2 pl-5">{r.gaps.map((g) => <li key={g}>{GAPS[g]}</li>)}</ul>
        </section>
      )}

      <section>
        <h2 className={h2}>Limites desta avaliação</h2>
        <ul className="mt-3 max-w-2xl list-disc space-y-2 pl-5">{(normed ? LIMITS_TEXT.slice(2) : LIMITS_TEXT).map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="mt-3"><Link href="/metodologia" className="text-accent underline">Como o resultado é calculado</Link></p>
      </section>

      <section className="no-print flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button className="btn btn-main" onClick={savePdf} disabled={pdf === 'busy'}>{pdf === 'busy' ? 'Gerando PDF' : 'Baixar PDF'}</button>
        <button className="btn btn-soft" onClick={() => download(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }), `cognitus-iq-${day}.json`)}>Baixar dados (JSON)</button>
        {pdf === 'error' && <p role="alert" className="text-bad">Não foi possível gerar o PDF. Use a impressão do navegador.</p>}
        {!signedIn && <p className="w-full text-muted">Este resultado não está guardado no servidor. Baixe-o antes de fechar a aba.</p>}
      </section>
    </div>
  )
}
