import Link from 'next/link'
import { signOut } from '@/app/(conta)/actions'
import { accountsEnabled } from '@/lib/env'
import { currentUser } from '@/lib/supabase/server'
import { ThemeToggle } from './theme-toggle'

export function Mark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M2 26C9 26 11 6 16 6s7 20 14 20" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M16 11v15" stroke="var(--band)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

export async function SiteHeader() {
  const accounts = accountsEnabled()
  const user = accounts ? await currentUser() : null
  const link = 'rounded-md px-2.5 py-2 hover:bg-tint sm:px-3'
  return (
    <header className="no-print border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 py-2 sm:px-6">
        <Link href="/" className="mr-auto flex items-center gap-2 py-2 text-lg font-semibold tracking-tight">
          <Mark /> Cognitus IQ
        </Link>
        <nav aria-label="Principal" className="flex items-center text-[0.95rem]">
          <Link href="/metodologia" className={link}>Metodologia</Link>
          {user ? (
            <>
              <Link href="/meus-dados" className={link}>Meus dados</Link>
              <form action={signOut}><button className={link}>Sair</button></form>
            </>
          ) : accounts && <Link href="/entrar" className={link}>Entrar</Link>}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  )
}
