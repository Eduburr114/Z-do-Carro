import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { DemoResult } from '@/components/report/demo-result'

export const metadata: Metadata = { title: 'Resultado' }

export default function Page() {
  return <><SiteHeader /><main id="conteudo" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6"><DemoResult /></main></>
}
