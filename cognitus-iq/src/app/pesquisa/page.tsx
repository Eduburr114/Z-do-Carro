import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ActionForm, Field, Select } from '@/components/form'
import { SiteHeader } from '@/components/site-header'
import { account } from '@/lib/account'
import { currentUser, rpc, userClient } from '@/lib/supabase/server'
import { decideCalibration, importCalibration, setRole } from './actions'
import { ItemTable, type ItemRow } from './item-table'

export const metadata: Metadata = { title: 'Pesquisa' }

type Calibration = { id: string; status: 'draft' | 'approved' | 'superseded' | 'rejected'; source: string; participants: number; importedAt: string; mine: boolean; calibratedItems: number; flaggedItems: number; difItems: number; sufficientNorms: number }
type Overview = { completed: number; abandoned: number; consenting: number; responses: number; items: ItemRow[]; calibrations: Calibration[] }
const STATUS = { draft: 'Rascunho', approved: 'Em uso', superseded: 'Substituída', rejected: 'Recusada' }

export default async function Page() {
  if (!(await currentUser())) redirect('/entrar?voltar=/pesquisa')
  const me = await account()
  if (!me.role) notFound()
  const o = await rpc<Overview>(await userClient(), 'research_overview')
  const admin = me.role === 'admin'
  const enough = o.items.filter((i) => i.n >= (i.model === '3PL' ? 500 : 200)).length
  const h2 = 'text-2xl'
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 space-y-14 px-4 py-12 sm:px-6">
        <header>
          <h1 className="text-4xl">Pesquisa</h1>
          <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 md:grid-cols-4">
            {([['Avaliações concluídas', o.completed], ['Não concluídas', o.abandoned], ['Participantes na pesquisa', o.consenting], ['Respostas para pesquisa', o.responses]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="text-3xl font-semibold tabular-nums">{v.toLocaleString('pt-BR')}</dd></div>)}
          </dl>
          <p className="mt-5 max-w-2xl">{enough} de {o.items.length} questões têm respostas suficientes para calibrar: 200 nas abertas e 500 nas de escolha.</p>
        </header>

        <section>
          <h2 className={h2}>Exportar para análise</h2>
          <p className="mt-3 max-w-2xl">Só pessoas com consentimento de pesquisa vigente, com código aleatório. Cada exportação fica registrada. Trate os arquivos como dados pessoais.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className="btn btn-soft" href="/api/pesquisa/exportar" download>Respostas (CSV)</a>
            <a className="btn btn-soft" href="/api/pesquisa/exportar?tipo=externos" download>Outros testes (CSV)</a>
          </div>
        </section>

        <section>
          <h2 className={h2}>Calibrações</h2>
          <p className="mt-3 max-w-2xl">Os parâmetros e as normas só mudam quando um administrador aprova uma calibração importada por outra pessoa.</p>
          {o.calibrations.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {o.calibrations.map((c) => (
                <li key={c.id} className="py-4">
                  <p><strong>{STATUS[c.status]}</strong>, {c.source}, {c.participants.toLocaleString('pt-BR')} participantes, {new Date(c.importedAt).toLocaleDateString('pt-BR')}</p>
                  <p className="text-muted">{c.calibratedItems} questões calibradas, {c.flaggedItems} com alerta, {c.difItems} comparações com DIF, {c.sufficientNorms} normas com amostra suficiente</p>
                  {c.status === 'draft' && admin && (c.mine ? <p className="mt-2">Você importou esta calibração. Outro administrador precisa decidir.</p> : (
                    <div className="flex flex-wrap gap-3">
                      <ActionForm action={decideCalibration} submit="Aprovar e pôr em uso" confirm="Aprovar troca os parâmetros e as normas de todas as próximas avaliações. Continuar?"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="sim" /></ActionForm>
                      <ActionForm action={decideCalibration} submit="Recusar" soft><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="nao" /></ActionForm>
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={importCalibration} submit="Importar calibração" soft className="mt-4 max-w-md">
            <label htmlFor="arquivo" className="font-semibold">Arquivo calibracao.json</label>
            <input id="arquivo" name="file" type="file" accept="application/json,.json" className="field mt-1.5" required />
          </ActionForm>
        </section>

        <section><h2 className={h2}>Questões</h2><ItemTable items={o.items} /></section>

        {admin && (
          <section>
            <h2 className={h2}>Equipe</h2>
            <ActionForm action={setRole} submit="Salvar permissão" soft className="max-w-md">
              <Field label="E-mail da conta" name="email" type="email" required />
              <div className="mt-4"><Select label="Permissão" name="role" options={{ researcher: 'Pesquisador', admin: 'Administrador' }} empty="Nenhuma (retirar)" /></div>
            </ActionForm>
          </section>
        )}
      </main>
    </>
  )
}
