import { notFound } from 'next/navigation'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { accountsEnabled } from '@/lib/env'

export default function Layout({ children }: { children: React.ReactNode }) {
  if (!accountsEnabled()) notFound()
  return <><SiteHeader /><main id="conteudo" className="mx-auto w-full max-w-md flex-1 px-4 py-12 sm:px-6">{children}</main><SiteFooter /></>
}
