import Link from 'next/link'
import { HomeDemo } from '@/components/home-demo'
import { FigureView } from '@/components/figure'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { DOMAIN_INFO, MODES } from '@/lib/engine/config'
import { DOMAINS, type Mode } from '@/lib/engine/types'
import { PRACTICE } from '@/lib/practice'

const abs = PRACTICE.ABS.content

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:py-16">
          <div>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem]">Uma medida só vale pelo tamanho da sua incerteza</h1>
            <p className="mt-5 max-w-lg font-serif text-[1.25rem] leading-relaxed">
              O Cognitus IQ avalia oito habilidades cognitivas com questões que se ajustam às suas respostas. No fim, mostra a estimativa e também o quanto ela pode estar errada.
            </p>
            <p className="mt-4 max-w-lg text-muted">Em desenvolvimento e ainda não validado: o resultado de hoje é experimental e não é um QI.</p>
            <Link href="/avaliacao" className="btn btn-main mt-7 px-7 text-lg">Fazer a avaliação</Link>
          </div>
          <HomeDemo />
        </section>

        <section className="grid gap-10 border-t border-line py-14 lg:grid-cols-[20rem_1fr]">
          <div>
            <h2 className="text-3xl">Oito habilidades, 400 questões originais</h2>
            {abs.type === 'matrix' && (
              <div className="mt-6 grid max-w-60 grid-cols-3 gap-1.5" aria-hidden>
                {abs.cells.map((f, i) => <FigureView key={i} f={f} className="rounded border border-line bg-surface" />)}
                <span className="grid place-items-center rounded border-2 border-dashed border-accent text-2xl font-semibold text-accent">?</span>
              </div>
            )}
          </div>
          <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {DOMAINS.map((d) => <div key={d}><dt className="text-lg font-semibold">{DOMAIN_INFO[d].name}</dt><dd className="mt-1 text-muted">{DOMAIN_INFO[d].measures}</dd></div>)}
          </dl>
        </section>

        <section className="border-t border-line py-14">
          <h2 className="text-3xl">Três durações</h2>
          <p className="mt-3 max-w-2xl text-muted">Mais questões, menos incerteza. Os tempos vêm de simulações do teste e serão revistos com aplicações reais.</p>
          <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Modalidades">
            <table className="w-full min-w-[34rem] text-left">
              <thead><tr className="border-b border-ink"><th className="py-2 pr-4 font-semibold">Modalidade</th><th className="py-2 pr-4 font-semibold">Duração</th><th className="py-2 pr-4 font-semibold">Questões por domínio</th></tr></thead>
              <tbody>
                {(Object.keys(MODES) as Mode[]).map((m) => (
                  <tr key={m} className="border-b border-line"><th scope="row" className="py-3 pr-4 text-lg font-semibold">{MODES[m].label}</th><td className="py-3 pr-4">{MODES[m].range}</td><td className="py-3 pr-4">{m === 'express' ? '2 ou 3' : `${MODES[m].rule.minItems} a ${MODES[m].rule.maxItems}`}, e até {MODES[m].override.VEL!.maxItems} em velocidade</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-x-14 gap-y-10 border-t border-line py-14 md:grid-cols-2">
          <div>
            <h2 className="text-3xl">O que você recebe hoje</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>O nível de dificuldade alcançado, no geral e em cada domínio.</li>
              <li>O intervalo de 95% de cada estimativa.</li>
              <li>Diferenças entre domínios, só quando superam a margem de erro.</li>
              <li>Sinais de consistência das suas respostas.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl">O que ainda não existe</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>QI e percentil: dependem de uma amostra normativa da população.</li>
              <li>Dificuldades medidas em pessoas: as atuais são estimativas dos autores.</li>
              <li>Comparação com testes reconhecidos ou uso clínico.</li>
            </ul>
            <p className="mt-4"><Link href="/metodologia" className="text-accent underline">O que falta para validar</Link></p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
