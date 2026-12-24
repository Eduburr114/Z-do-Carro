import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ActionForm, Field } from '@/components/form'
import { SiteHeader } from '@/components/site-header'
import { account } from '@/lib/account'
import { buildCatalog } from '@/lib/engine/catalog'
import { DOMAIN_INFO } from '@/lib/engine/config'
import { currentUser } from '@/lib/supabase/server'
import { setItemStatus } from '../actions'
import { Preview } from './preview'

export const metadata: Metadata = { title: 'Questão' }

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item: id } = await params
  if (!(await currentUser())) redirect('/entrar?voltar=/pesquisa')
  // O gabarito só é lido depois desta verificação.
  if (!(await account()).role) notFound()
  const item = buildCatalog().items.get(id)
  if (!item) notFound()
  const key = item.format === 'choice' ? String.fromCharCode(65 + Number(item.key)) : Array.isArray(item.key) ? item.key.map((k) => k + 1).join(', ') : String(item.key)
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <p><Link href="/pesquisa" className="text-accent underline">Pesquisa</Link></p>
        <h1 className="mt-2 text-3xl">Questão {item.id}</h1>
        <p className="mt-1 text-muted">{DOMAIN_INFO[item.domain].name}, nível {item.level}, tipo {item.family}, modelo {item.model}</p>
        <div className="mt-8 rounded-lg border border-line p-5"><Preview item={{ id: item.id, format: item.format, content: item.content, deadlineSeconds: null }} /></div>
        <section className="mt-8 rounded-lg bg-tint p-5"><h2 className="text-xl">Gabarito: {key}</h2><p className="mt-2 font-serif text-lg">{item.explanation}</p></section>
        <section className="mt-10 max-w-lg">
          <h2 className="text-xl">Mudar a situação</h2>
          <ActionForm action={setItemStatus} submit="Registrar decisão" soft>
            <input type="hidden" name="item" value={item.id} />
            <label className="mt-4 block font-semibold">Situação<select name="status" className="field mt-1.5 font-normal"><option value="under_review">Em revisão</option><option value="active">Em uso</option><option value="retired">Retirada</option></select></label>
            <Field label="Justificativa" name="reason" minLength={10} hint="Fica registrada com a data e o responsável." required />
          </ActionForm>
        </section>
      </main>
    </>
  )
}
