import 'server-only'
import { z } from 'zod'
import { EngineError } from '@/lib/engine/session'
import { accountsEnabled } from '@/lib/env'
import { sealedStore, supabaseStore, type Store } from '@/lib/store'
import { currentUser, RpcFailure } from '@/lib/supabase/server'

export const refSchema = z.string().max(60_000).regex(/^(d\.[\w-]+|s\.[0-9a-f-]{36})$/)

/** Demonstração usa estado cifrado; sessões de conta exigem login. */
export async function storeFor(ref: string | null): Promise<Store> {
  if (ref?.startsWith('d.')) return sealedStore
  const user = accountsEnabled() ? await currentUser() : null
  if (user) return supabaseStore(user.id)
  if (ref) throw new RpcFailure('Entre na sua conta para continuar a avaliação.', '28000')
  return sealedStore
}

/** Trata erros e recusa chamadas vindas de outros sites. */
export async function handle<S extends z.ZodType>(req: Request, schema: S, run: (body: z.infer<S>) => Promise<unknown>): Promise<Response> {
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!origin || new URL(origin).host !== host) return Response.json({ error: 'Origem não permitida.' }, { status: 403 })
  const body = schema.safeParse(await req.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'Dados inválidos.' }, { status: 400 })
  try {
    return Response.json(await run(body.data), { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    if (e instanceof EngineError) return Response.json({ error: e.message }, { status: 409 })
    if (e instanceof RpcFailure) return Response.json({ error: e.message }, { status: { '28000': 401, '42501': 403, P0002: 404, '40001': 409, P0001: 422 }[e.code] ?? 500 })
    console.error(e)
    return Response.json({ error: 'Não foi possível concluir. Tente de novo em instantes.' }, { status: 500 })
  }
}
