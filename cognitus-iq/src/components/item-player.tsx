'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { Answer, Content, PublicItem } from '@/lib/engine/types'
import { FigureView, Glyph } from './figure'
import { spanOf } from './three/geometry'
import { Polycube } from './three/polycube'

type Props = {
  item: PublicItem
  submitLabel?: string
  busy?: boolean
  onAnswer: (answer: Answer, rtMs: number) => void
  /** avisa que o estímulo de memória está na tela (sair da página nesse momento anula o item) */
  onPresenting?: (on: boolean) => void
}

const letter = (i: number) => String.fromCharCode(65 + i)

// ---------------------------------------------------------------------------- enunciados

function Sequence({ glyphs }: { glyphs: string[] }) {
  return <span className="inline-flex flex-wrap gap-1.5">{glyphs.map((s, i) => <Glyph key={i} name={s} className="size-7 sm:size-9" />)}</span>
}

const DIGIT_TASK = { forward: 'na mesma ordem', backward: 'de trás para a frente', sorted: 'em ordem crescente' }
const Arrow = () => <svg viewBox="0 0 24 12" className="w-7 shrink-0 text-muted" aria-label="transforma-se em" role="img"><path d="M1 6h20m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>

function Stimulus({ c }: { c: Content }) {
  const stem = 'max-w-[40rem] font-serif text-[1.2rem] leading-relaxed sm:text-[1.3rem]'
  switch (c.type) {
    case 'text':
      return (
        <div>
          <p className={stem}>{c.stem}</p>
          {c.sequence && (
            <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-3xl font-semibold tabular-nums sm:gap-x-8 sm:text-4xl">
              {c.sequence.map((n, i) => <span key={i}>{n}</span>)}<span className="text-accent" aria-label="número que falta">?</span>
            </p>
          )}
        </div>
      )
    case 'matrix':
      return (
        <div>
          <p className={stem}>Qual figura completa o quadro?</p>
          <div className="mt-5 grid w-full max-w-[21rem] grid-cols-3 gap-1.5" role="img" aria-label="Quadro de três linhas e três colunas; falta a última figura.">
            {c.cells.map((f, i) => <FigureView key={i} f={f} className="rounded border border-line bg-surface" />)}
            <span className="grid place-items-center rounded border-2 border-dashed border-accent text-3xl font-semibold text-accent">?</span>
          </div>
        </div>
      )
    case 'series':
      return (
        <div>
          <p className={stem}>Qual figura vem em seguida?</p>
          <div className="mt-5 grid max-w-2xl grid-cols-3 gap-2 sm:grid-cols-6" role="img" aria-label="Série de cinco figuras; falta a sexta.">
            {c.cells.map((f, i) => <FigureView key={i} f={f} className="rounded border border-line bg-surface" />)}
            <span className="grid aspect-square place-items-center rounded border-2 border-dashed border-accent text-3xl font-semibold text-accent">?</span>
          </div>
        </div>
      )
    case 'analogy':
      return (
        <div>
          <p className={stem}>A mesma transformação dos exemplos, aplicada à última figura, dá qual resultado?</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-10 gap-y-4">
            {c.pairs.map(([a, b], i) => (
              <span key={i} className="flex items-center gap-3"><FigureView f={a} label={`Exemplo ${i + 1}, antes`} className="size-24" /><Arrow /><FigureView f={b} label={`Exemplo ${i + 1}, depois`} className="size-24" /></span>
            ))}
            <span className="flex items-center gap-3 rounded-lg bg-tint p-3"><FigureView f={c.query} label="Figura a transformar" className="size-24" /><Arrow /><span className="grid size-24 place-items-center text-3xl font-semibold text-accent">?</span></span>
          </div>
        </div>
      )
    case 'operators':
      return (
        <div>
          <p className={stem}>Cada sinal representa sempre a mesma operação sobre a sequência. Descubra-a pelos exemplos e resolva a última linha{c.query.ops.length > 1 ? ', aplicando os sinais da esquerda para a direita' : ''}.</p>
          <div className="mt-5 space-y-2">
            {c.examples.map((e, i) => (
              <p key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1"><Sequence glyphs={e.in} /><b className="text-2xl text-accent">{e.op}</b><Arrow /><Sequence glyphs={e.out} /></p>
            ))}
            <p className="mt-4 flex w-fit flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-tint p-3"><Sequence glyphs={c.query.in} /><b className="text-2xl text-accent">{c.query.ops.join(' ')}</b><Arrow /><span className="text-3xl font-semibold text-accent">?</span></p>
          </div>
        </div>
      )
    case 'rotation':
      return (
        <div>
          <p className={stem}>Qual destas peças é o modelo visto de outro ângulo?</p>
          <Polycube cubes={c.target} span={spanOf([c.target, ...c.options])} label="Modelo" className="mt-3 size-56 sm:size-64" />
        </div>
      )
    case 'projection':
      return (
        <div>
          <p className={stem}>{c.stem}</p>
          <Polycube cubes={c.target} span={spanOf([c.target], 0.6)} front label="Peça tridimensional; a seta aponta para a frente dela" className="mt-3 size-60 sm:size-72" />
          <p className="flex items-center gap-2 text-[0.95rem] text-muted"><span className="inline-block size-3 rounded-sm bg-band" aria-hidden /> A seta indica o lado da frente.</p>
        </div>
      )
    case 'folding':
      return (
        <div>
          <p className={stem}>Uma folha quadrada é dobrada nas linhas tracejadas e depois furada. Como ela fica quando aberta?</p>
          <ol className="mt-5 grid max-w-lg grid-cols-4 gap-3 sm:gap-4">
            {c.steps.map((f, i) => (
              <li key={i} className="text-center text-[0.95rem] text-muted"><FigureView f={f} label={`Passo ${i + 1}`} className="w-full" />{i === c.steps.length - 1 ? 'Furos' : `Dobra ${i + 1}`}</li>
            ))}
          </ol>
        </div>
      )
    case 'stack':
      return (
        <div>
          <p className={stem}>{c.stem}</p>
          <Polycube cubes={c.target} span={spanOf([c.target])} label="Pilha de cubos" className="mt-3 size-64 sm:size-80" />
        </div>
      )
    case 'search':
      return (
        <div>
          <p className={stem}>Alguma das duas figuras da esquerda aparece na fileira?</p>
          <div className="mt-6 flex flex-wrap items-center gap-6">
            <span className="flex gap-2 rounded-lg bg-tint p-2.5">{c.targets.map((f, i) => <FigureView key={i} f={f} label="Figura procurada" className="size-12 sm:size-14" />)}</span>
            <span className="flex flex-wrap gap-2">{c.row.map((f, i) => <FigureView key={i} f={f} label="Figura da fileira" className="size-11 sm:size-14" />)}</span>
          </div>
        </div>
      )
    case 'code':
      return (
        <div>
          <p className={stem}>Que número corresponde à figura destacada?</p>
          <div className="mt-5 flex max-w-xl overflow-hidden rounded-lg border border-line bg-surface">
            {c.table.map((t) => <span key={t.d} className="min-w-0 flex-1 border-r border-line px-1 py-2 text-center last:border-0 sm:px-2"><FigureView f={t.g} label={`Figura do número ${t.d}`} className="mx-auto w-full max-w-12" /><b className="tabular-nums">{t.d}</b></span>)}
          </div>
          <span className="mt-5 inline-block rounded-lg bg-tint p-3"><FigureView f={c.probe} label="Figura destacada" className="size-16" /></span>
        </div>
      )
    case 'compare':
      return (
        <div>
          <p className={stem}>As duas sequências são iguais?</p>
          <div className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-3xl font-medium tracking-[0.14em] sm:text-4xl"><span>{c.left}</span><span>{c.right}</span></div>
        </div>
      )
    case 'tally':
      return (
        <div>
          <p className={stem}>Quantas vezes a figura destacada aparece no conjunto?</p>
          <div className="mt-5 flex flex-wrap items-center gap-6">
            <span className="rounded-lg bg-tint p-2.5"><FigureView f={c.target} label="Figura destacada" className="size-14" /></span>
            <span className="flex max-w-md flex-wrap gap-1.5">{c.row.map((f, i) => <FigureView key={i} f={f} label="Figura do conjunto" className="size-10" />)}</span>
          </div>
        </div>
      )
    default:
      return null
  }
}

function OptionBody({ c, i }: { c: Content; i: number }) {
  if (c.type === 'rotation') return <Polycube cubes={c.options[i]} span={spanOf([c.target, ...c.options])} label={`Peça ${letter(i)}`} className="mx-auto aspect-square w-full max-w-44" />
  if (c.type === 'operators') return <Sequence glyphs={c.options[i]} />
  if (!('options' in c) || !c.options) return null
  const o = c.options[i]
  if (typeof o === 'string') return <span className="font-serif text-[1.1rem]">{o}</span>
  return <FigureView f={o as Extract<typeof o, { k: string }>} label={`Figura ${letter(i)}`} className="mx-auto aspect-square w-full max-w-32" />
}

const VISUAL = new Set(['matrix', 'series', 'analogy', 'rotation', 'projection', 'folding'])

// -------------------------------------------------------------------- respostas construídas

function NumberAnswer({ prompt, submitLabel, busy, onSubmit }: { prompt?: string; submitLabel: string; busy?: boolean; onSubmit: (n: number | null) => void }) {
  const [v, setV] = useState('')
  const id = useId()
  return (
    <form className="max-w-xs" onSubmit={(e) => { e.preventDefault(); if (/^-?\d{1,9}$/.test(v)) onSubmit(Number(v)) }}>
      <label htmlFor={id} className="block font-semibold">{prompt ?? 'Sua resposta'}</label>
      <input id={id} autoFocus autoComplete="off" inputMode="numeric" className="field mt-2 text-2xl font-semibold tabular-nums" value={v} onChange={(e) => setV(e.target.value.replace('−', '-').replace(/(?!^-)\D/g, '').slice(0, 9))} />
      <Actions submitLabel={submitLabel} disabled={busy || !/^-?\d+$/.test(v)} busy={busy} onSkip={() => onSubmit(null)} />
    </form>
  )
}

function Actions({ submitLabel, disabled, busy, onSkip }: { submitLabel: string; disabled?: boolean; busy?: boolean; onSkip: () => void }) {
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <button className="btn btn-main" disabled={disabled}>{submitLabel}</button>
      <button type="button" className="btn hover:bg-tint" disabled={busy} onClick={onSkip}>Não sei</button>
    </div>
  )
}

function DigitsAnswer({ n, mode, submitLabel, busy, onSubmit }: { n: number; mode: keyof typeof DIGIT_TASK; submitLabel: string; busy?: boolean; onSubmit: (s: string | null) => void }) {
  const [v, setV] = useState('')
  const id = useId()
  return (
    <form className="max-w-sm" onSubmit={(e) => { e.preventDefault(); if (v) onSubmit(v) }}>
      <label htmlFor={id} className="block font-serif text-[1.2rem]">Digite os números {DIGIT_TASK[mode]}.</label>
      <input id={id} autoFocus autoComplete="off" inputMode="numeric" className="field mt-3 text-3xl font-semibold tracking-[0.3em] tabular-nums" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, n + 2))} />
      <Actions submitLabel={submitLabel} disabled={busy || !v} busy={busy} onSkip={() => onSubmit(null)} />
    </form>
  )
}

function CellsAnswer({ grid, n, mode, submitLabel, busy, onSubmit }: { grid: number; n: number; mode: 'forward' | 'backward'; submitLabel: string; busy?: boolean; onSubmit: (s: number[] | null) => void }) {
  const [v, setV] = useState<number[]>([])
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.length) onSubmit(v) }}>
      <p className="font-serif text-[1.2rem]">Toque nas {n} casas {mode === 'forward' ? 'na ordem em que acenderam' : 'na ordem inversa: da última para a primeira'}.</p>
      <div className="mt-4 grid w-full max-w-80 gap-2" style={{ gridTemplateColumns: `repeat(${grid}, 1fr)` }}>
        {Array.from({ length: grid * grid }, (_, i) => {
          const k = v.indexOf(i)
          return (
            <button key={i} type="button" aria-label={`Linha ${Math.floor(i / grid) + 1}, coluna ${(i % grid) + 1}${k >= 0 ? `, marcada em ${k + 1}º` : ''}`} aria-pressed={k >= 0} disabled={k < 0 && v.length >= n}
              className={`grid aspect-square place-items-center rounded-md border-[1.5px] text-lg font-semibold ${k >= 0 ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:border-accent'}`}
              onClick={() => { if (k < 0) setV([...v, i]) }}>{k >= 0 ? k + 1 : ''}</button>
          )
        })}
      </div>
      <button type="button" className="mt-3 min-h-11 text-accent underline disabled:text-muted disabled:no-underline" disabled={!v.length} onClick={() => setV(v.slice(0, -1))}>Desfazer a última</button>
      <Actions submitLabel={submitLabel} disabled={busy || v.length !== n} busy={busy} onSkip={() => onSubmit(null)} />
    </form>
  )
}

/** Apresenta a sequência uma única vez, sob comando da pessoa. */
function MemoryItem({ c, submitLabel, busy, onAnswer, onPresenting }: { c: Extract<Content, { type: 'digits' | 'cells' | 'updating' }>; submitLabel: string; busy?: boolean; onAnswer: Props['onAnswer']; onPresenting?: Props['onPresenting'] }) {
  const [step, setStep] = useState(-1) // -1 pronto; 0..n-1 exibindo; n respondendo
  const start = useRef(0)
  const frames: (string | number)[] = c.type === 'updating' ? c.frames : c.sequence
  useEffect(() => {
    if (step < 0 || step >= frames.length) return
    const t = setTimeout(() => {
      if (step === frames.length - 1) { start.current = performance.now(); onPresenting?.(false) }
      setStep(step + 1)
    }, c.itemMs)
    return () => clearTimeout(t)
  }, [step, frames.length, c.itemMs, onPresenting])
  const send = (a: Answer) => onAnswer(a, performance.now() - start.current)

  if (step < 0)
    return (
      <div className="max-w-xl">
        <p className="font-serif text-[1.2rem] leading-relaxed sm:text-[1.3rem]">
          {c.type === 'digits' && <>Você verá {frames.length} números, um de cada vez. Depois, digite-os <strong>{DIGIT_TASK[c.mode]}</strong>.</>}
          {c.type === 'cells' && <>{frames.length} casas vão acender, uma de cada vez. Depois, toque nelas <strong>{c.mode === 'forward' ? 'na mesma ordem' : 'na ordem inversa'}</strong>.</>}
          {c.type === 'updating' && <>Você verá valores iniciais e depois contas que os alteram, um passo de cada vez. Guarde sempre o <strong>valor atualizado</strong> de cada letra.</>}
        </p>
        <button autoFocus className="btn btn-main mt-6" onClick={() => { onPresenting?.(true); setStep(0) }}>Mostrar sequência</button>
      </div>
    )
  if (step < frames.length)
    return c.type === 'cells' ? (
      <div className="grid w-full max-w-80 gap-2" style={{ gridTemplateColumns: `repeat(${c.grid}, 1fr)` }} role="img" aria-label="Casas acendendo em sequência">
        {Array.from({ length: c.grid * c.grid }, (_, i) => <span key={i} className={`aspect-square rounded-md border-[1.5px] ${c.sequence[step] === i ? 'border-accent bg-accent' : 'border-line bg-surface'}`} />)}
      </div>
    ) : (
      <p key={step} className="appear grid h-56 max-w-xl place-items-center text-7xl font-semibold tabular-nums" aria-live="assertive">{frames[step]}</p>
    )
  if (c.type === 'digits') return <DigitsAnswer n={c.sequence.length} mode={c.mode} {...{ submitLabel, busy }} onSubmit={send} />
  if (c.type === 'cells') return <CellsAnswer grid={c.grid} n={c.sequence.length} mode={c.mode} {...{ submitLabel, busy }} onSubmit={send} />
  return <NumberAnswer prompt={`Quanto vale ${c.ask}?`} {...{ submitLabel, busy }} onSubmit={send} />
}

// ----------------------------------------------------------------------------- item inteiro

/** Use com `key={item.id}`: cada item monta um componente novo, com cronômetro próprio. */
export function ItemPlayer({ item, submitLabel = 'Confirmar', busy, onAnswer, onPresenting }: Props) {
  const c = item.content
  const [choice, setChoice] = useState<number | null>(null)
  const start = useRef(0)
  const sent = useRef(false)
  const name = useId()
  const heading = useRef<HTMLDivElement>(null)
  const speeded = item.deadlineSeconds !== null
  const options = 'options' in c && c.options ? c.options : null

  const send = useCallback((a: Answer, rt?: number) => {
    if (sent.current) return
    sent.current = true
    onAnswer(a, rt ?? performance.now() - start.current)
  }, [onAnswer])

  useEffect(() => { start.current = performance.now(); if (c.type !== 'digits' && c.type !== 'cells' && c.type !== 'updating' && item.format === 'choice') heading.current?.focus({ preventScroll: true }) }, [c.type, item.format])
  useEffect(() => { if (!busy) sent.current = false }, [busy])
  useEffect(() => {
    if (item.deadlineSeconds === null) return
    const ms = item.deadlineSeconds * 1000
    const t = setTimeout(() => send(null, ms), ms)
    return () => clearTimeout(t)
  }, [item.deadlineSeconds, send])
  useEffect(() => {
    if (!options) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const i = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : e.key.length === 1 ? e.key.toLowerCase().charCodeAt(0) - 97 : -1
      if (i < 0 || i >= options.length) return
      if (speeded) send(i)
      else setChoice(i)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options, speeded, send])

  if (c.type === 'digits' || c.type === 'cells' || c.type === 'updating') return <MemoryItem c={c} {...{ submitLabel, busy, onPresenting }} onAnswer={send} />

  return (
    <div className="appear">
      <div ref={heading} tabIndex={-1} className="outline-none"><Stimulus c={c} /></div>
      {speeded && options ? (
        <>
          <div className="mt-6 h-1.5 max-w-xl overflow-hidden rounded-full bg-line" role="presentation">
            <div className="h-full origin-left rounded-full bg-band" style={{ animation: `drain ${item.deadlineSeconds}s linear forwards` }} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5" role="group" aria-label="Respostas">
            {(options as string[]).map((o, i) => <button key={i} type="button" disabled={busy} className="btn btn-soft min-h-14 min-w-14 text-lg" onClick={() => send(i)}>{o}</button>)}
          </div>
        </>
      ) : options ? (
        <form className="mt-8" onSubmit={(e) => { e.preventDefault(); if (choice !== null) send(choice) }}>
          <fieldset disabled={busy}>
            <legend className="sr-only">Alternativas</legend>
            <div className={VISUAL.has(c.type) ? 'grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3' : 'grid max-w-2xl gap-2.5'}>
              {options.map((_, i) => (
                <label key={i} className={`option ${VISUAL.has(c.type) ? 'p-3' : 'flex items-center gap-3 px-4 py-3'}`}>
                  <input type="radio" name={name} className="sr-only" checked={choice === i} onChange={() => setChoice(i)} />
                  <span className={`font-semibold text-muted ${VISUAL.has(c.type) ? 'absolute left-3 top-2' : 'w-4'}`}>{letter(i)}</span>
                  <OptionBody c={c} i={i} />
                </label>
              ))}
            </div>
          </fieldset>
          <Actions submitLabel={submitLabel} disabled={busy || choice === null} busy={busy} onSkip={() => send(null)} />
        </form>
      ) : (
        <div className="mt-8"><NumberAnswer {...{ submitLabel, busy }} onSubmit={send} /></div>
      )}
    </div>
  )
}
