import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ReportView } from '@/components/report/report-view'
import { SiteHeader } from '@/components/site-header'
import type { Report } from '@/lib/engine/types'
import { currentUser, rpc, RpcFailure, userClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Resultado' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  if (!(await currentUser())) redirect(`/entrar?voltar=/resultado/${id}`)
  const report = await rpc<Report>(await userClient(), 'my_result', { p_session: id }).catch((e) => { if (e instanceof RpcFailure && e.code === 'P0002') notFound(); throw e })
  return <><SiteHeader /><main id="conteudo" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6"><ReportView report={report} signedIn /></main></>
}
