import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { addExternalScore, deleteAccount, saveDemographics, setConsent } from '@/app/(conta)/actions'
import { ActionForm, Field, Select } from '@/components/form'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { account, consentDocuments } from '@/lib/account'
import { MODES } from '@/lib/engine/config'
import { currentUser } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Meus dados' }
const day = (v: string) => new Date(v).toLocaleDateString('pt-BR', { dateStyle: 'medium', timeZone: 'America/Sao_Paulo' })

export default async function Page() {
  const user = await currentUser()
  if (!user) redirect('/entrar?voltar=/meus-dados')
  const [me, docs] = await Promise.all([account(), consentDocuments()])
  const research = me.consents.research === docs.research.version
  const h2 = 'text-2xl'
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-3xl flex-1 space-y-14 px-4 py-12 sm:px-6">
        <header>
          <h1 className="text-4xl">Meus dados</h1>
          <p className="mt-2 text-muted">{user.email}</p>
          {me.role && <p className="mt-3"><Link href="/pesquisa" className="text-accent underline">Abrir a área de pesquisa</Link></p>}
        </header>

        <section>
          <h2 className={h2}>Avaliações</h2>
          {me.sessions.length === 0 ? (
            <p className="mt-3">Você ainda não fez nenhuma. <Link href="/avaliacao" className="text-accent underline">Fazer a avaliação</Link></p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {me.sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="font-semibold">{MODES[s.mode].label}</span>
                  <span className="text-muted">{day(s.startedAt)}</span>
                  <span className="ml-auto">
                    {s.status === 'completed' ? <Link href={`/resultado/${s.id}`} className="text-accent underline">Ver resultado</Link> : s.status === 'open' ? <Link href={`/avaliacao?sessao=${s.id}`} className="text-accent underline">Continuar</Link> : <span className="text-muted">Não concluída</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className={h2}>Participar da pesquisa</h2>
          <p className="mt-3 max-w-2xl">Opcional. Suas respostas ajudam a calibrar as questões e a encontrar as que são injustas com algum grupo. Recusar não muda o seu teste.</p>
          <details className="mt-3"><summary className="cursor-pointer font-semibold text-accent">Ler o termo de pesquisa</summary><p className="mt-2 max-w-2xl whitespace-pre-line font-serif">{docs.research.body}</p></details>
          <ActionForm action={setConsent} submit={research ? 'Retirar consentimento' : 'Li o termo e aceito participar'} soft={research} confirm={research ? 'Retirar o consentimento apaga seus dados demográficos e resultados de outros testes. Continuar?' : undefined}>
            <input type="hidden" name="purpose" value="research" /><input type="hidden" name="granted" value={research ? 'nao' : 'sim'} />
          </ActionForm>
          {research && (
            <>
              <h3 className="mt-10 text-xl">Sobre você</h3>
              <p className="mt-1 text-muted">Tudo opcional.</p>
              <ActionForm action={saveDemographics} submit="Salvar informações">
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Select label="Sexo" name="sex" value={me.demographics?.sex} options={{ F: 'Feminino', M: 'Masculino', outro: 'Outro' }} />
                  <Select label="Escolaridade concluída" name="education" value={me.demographics?.education} options={{ fundamental: 'Até o ensino fundamental', medio: 'Ensino médio', superior: 'Ensino superior', pos: 'Pós-graduação' }} />
                  <Select label="Onde mora" name="region" value={me.demographics?.region} options={{ N: 'Norte', NE: 'Nordeste', CO: 'Centro-Oeste', SE: 'Sudeste', S: 'Sul', exterior: 'Fora do Brasil' }} />
                  <Select label="Língua materna" name="nativeLanguage" value={me.demographics?.nativeLanguage} options={{ pt: 'Português', outra: 'Outra' }} />
                </div>
              </ActionForm>
              <h3 className="mt-10 text-xl">Resultados de outros testes</h3>
              <p className="mt-1 max-w-2xl text-muted">Se um psicólogo já aplicou um teste reconhecido em você, a pontuação ajuda a verificar se o nosso mede a mesma coisa.</p>
              {me.externalScores.length > 0 && <ul className="mt-3 list-disc pl-5">{me.externalScores.map((x, i) => <li key={i}>{x.instrument}: {x.score} ({x.year})</li>)}</ul>}
              <ActionForm action={addExternalScore} submit="Adicionar resultado" soft>
                <div className="grid gap-x-4 sm:grid-cols-[2fr_1fr_1fr]">
                  <Field label="Teste" name="instrument" maxLength={80} required /><Field label="Pontuação" name="score" inputMode="decimal" required /><Field label="Ano" name="year" inputMode="numeric" maxLength={4} required />
                </div>
              </ActionForm>
            </>
          )}
        </section>

        <section>
          <h2 className={h2}>Baixar meus dados</h2>
          <p className="mt-3 max-w-2xl">Um arquivo com tudo o que guardamos sobre você: conta, consentimentos, respostas e resultados.</p>
          <a href="/api/me/export" download className="btn btn-soft mt-4">Baixar arquivo</a>
        </section>

        <section>
          <h2 className={h2}>Excluir a conta</h2>
          <p className="mt-3 max-w-2xl">Apaga na hora sua conta, respostas e resultados. Não dá para desfazer.</p>
          <ActionForm action={deleteAccount} submit="Excluir a conta e os dados" soft className="max-w-sm"><Field label="Digite EXCLUIR para confirmar" name="confirm" autoComplete="off" required /></ActionForm>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
