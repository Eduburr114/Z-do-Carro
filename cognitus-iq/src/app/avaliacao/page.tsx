import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { Runner } from '@/components/test/runner'
import { accountsEnabled } from '@/lib/env'
import { account, consentDocuments } from '@/lib/account'
import { currentUser } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Avaliação' }

export default async function Page({ searchParams }: { searchParams: Promise<{ sessao?: string }> }) {
  const { sessao } = await searchParams
  const accounts = accountsEnabled()
  const user = accounts ? await currentUser() : null
  const [me, docs] = user ? await Promise.all([account(), consentDocuments()]) : [null, null]
  const open = me?.sessions.find((s) => s.status === 'open' && (!sessao || s.id === sessao))
  return (
    <>
      <SiteHeader />
      <Runner signedIn={!!user} accounts={accounts} consented={!!docs && me?.consents.assessment === docs.assessment.version} term={docs?.assessment.body ?? null} openRef={open && sessao ? `s.${open.id}` : null} />
    </>
  )
}
