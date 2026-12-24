'use client'

import { useState } from 'react'
import { ItemPlayer } from '@/components/item-player'
import { PolycubeOrbit } from '@/components/three/polycube'
import { DOMAIN_INFO } from '@/lib/engine/config'
import type { Answer, View } from '@/lib/engine/types'
import { PRACTICE } from '@/lib/practice'

/** Instruções da seção e exemplo com retorno. É o único lugar do teste em que se mostra uma resposta certa. */
export function SectionIntro({ view, busy, onBegin }: { view: Extract<View, { phase: 'intro' }>; busy: boolean; onBegin: () => void }) {
  const info = DOMAIN_INFO[view.domain]
  const p = PRACTICE[view.domain]
  const [step, setStep] = useState<'read' | 'try' | 'done'>('read')
  const [ok, setOk] = useState(false)
  const [round, setRound] = useState(0)
  const minutes = Math.round(view.minutes)

  if (step === 'try')
    return (
      <div className="appear">
        <p className="mb-5 w-fit rounded-md bg-tint px-3 py-1.5 font-semibold">Exemplo: não conta para o resultado</p>
        <ItemPlayer key={round} item={{ id: 'exemplo', format: p.format, content: p.content, deadlineSeconds: p.deadlineSeconds }} submitLabel="Conferir" onAnswer={(a: Answer) => { setOk(a === p.key); setStep('done') }} />
      </div>
    )

  if (step === 'done')
    return (
      <div className="appear max-w-2xl" role="status">
        <h1 className={`text-3xl ${ok ? 'text-good' : ''}`}>{ok ? 'Certo.' : 'Não foi desta vez.'}</h1>
        <p className="mt-3 font-serif text-[1.15rem] leading-relaxed">{p.explanation}</p>
        {p.content.type === 'rotation' && (
          <figure className="mt-5">
            <PolycubeOrbit cubes={p.content.target} className="size-56 border border-line bg-surface" />
            <figcaption className="mt-2 text-muted">Arraste para girar o modelo e conferir. No teste, as peças ficam paradas.</figcaption>
          </figure>
        )}
        <p className="mt-5 text-muted">Daqui em diante não haverá indicação de acerto ou erro.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn btn-main" autoFocus disabled={busy} onClick={onBegin}>Começar a seção</button>
          <button className="btn btn-soft" disabled={busy} onClick={() => { setRound(round + 1); setStep('try') }}>Repetir o exemplo</button>
        </div>
      </div>
    )

  return (
    <div className="appear max-w-2xl">
      <h1 className="text-3xl sm:text-4xl">{info.name}</h1>
      <p className="mt-4 font-serif text-[1.2rem] leading-relaxed">{info.measures}</p>
      <p className="mt-4">{info.how}</p>
      <p className="mt-4">
        Até {view.maxItems} questões{view.domain === 'VEL' ? '.' : `, em até ${minutes < 2 ? 'um minuto e meio' : `${minutes} minutos`}.`} As questões ficam mais fáceis ou mais difíceis conforme suas respostas, então é normal errar parte delas. Se não souber, marque “Não sei” em vez de chutar.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <button className="btn btn-main" autoFocus onClick={() => setStep('try')}>Fazer um exemplo</button>
        <button className="btn hover:bg-tint" disabled={busy} onClick={onBegin}>Pular o exemplo</button>
      </div>
    </div>
  )
}
