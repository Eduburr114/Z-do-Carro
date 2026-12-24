import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { supabaseEnv } from '@/lib/env'

const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, path: '/' }

/** Cliente com a sessão da pessoa (cookies httpOnly). Só existe no servidor. */
export async function userClient() {
  const env = supabaseEnv()
  if (!env) throw new Error('Supabase não configurado')
  const jar = await cookies()
  return createServerClient(env.url, env.key, {
    cookieOptions: { ...cookieOptions, secure: env.url.startsWith('https://') },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const c of list) jar.set(c.name, c.value, { ...c.options, httpOnly: true })
        } catch {
          // Em Server Components não se grava cookie; o proxy já renovou a sessão.
        }
      },
    },
  })
}

/** Cliente com a chave secreta: só para o motor (funções engine_*) e exclusão de conta. */
export function serviceClient() {
  const env = supabaseEnv()
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!env || !secret) throw new Error('Supabase não configurado')
  return createClient(env.url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function currentUser(): Promise<{ id: string; email: string } | null> {
  if (!supabaseEnv()) return null
  const { data } = await (await userClient()).auth.getUser()
  return data.user ? { id: data.user.id, email: data.user.email ?? '' } : null
}

export class RpcFailure extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

type AnyClient = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code: string } | null }> }

// Mensagens escritas para a pessoa vêm destes códigos; qualquer outro erro fica no registro do servidor.
const VISIBLE = new Set(['P0001', 'P0002', '28000', '42501', '40001'])

export async function rpc<T>(client: unknown, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (client as AnyClient).rpc(fn, args)
  if (error) {
    if (VISIBLE.has(error.code) && !error.message.startsWith('permission denied')) throw new RpcFailure(error.message, error.code)
    console.error(`rpc ${fn}: ${error.code} ${error.message}`)
    throw new RpcFailure('Não foi possível concluir. Tente de novo em instantes.', error.code)
  }
  return data as T
}
