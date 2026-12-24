import type { NextRequest } from 'next/server'
import { accountsEnabled } from '@/lib/env'
import { userClient } from '@/lib/supabase/server'

/** Destino dos links do Supabase Auth: confirmação de cadastro (type=email) e recuperação de senha (type=recovery). */
export async function GET(req: NextRequest) {
  // Endereço relativo: mantém o domínio em que o cookie da sessão acabou de ser gravado.
  const go = (path: string, erro = false) => new Response(null, { status: 303, headers: { location: erro ? `${path}?erro=link` : path } })
  if (!accountsEnabled()) return go('/')
  const q = req.nextUrl.searchParams
  const [hash, code, type] = [q.get('token_hash'), q.get('code'), q.get('type')]
  const { auth } = await userClient()
  if (hash && (type === 'email' || type === 'recovery')) {
    const { error } = await auth.verifyOtp({ type, token_hash: hash })
    if (type === 'recovery') return error ? go('/recuperar', true) : go('/nova-senha')
    return error ? go('/entrar', true) : go('/meus-dados')
  }
  if (code) return (await auth.exchangeCodeForSession(code)).error ? go('/entrar', true) : go('/meus-dados')
  return go('/entrar', true)
}
