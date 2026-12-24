import pg from 'pg'
import { databaseUrl, resetDatabase } from '../../tools/local-stack/db'
import { callRpc, clearFunctionCache, type Claims } from '../../tools/local-stack/rpc'

export async function setup(name: string) {
  clearFunctionCache()
  await resetDatabase(name)
  const db = new pg.Client({ connectionString: databaseUrl(name) })
  await db.connect()
  const user = async (email: string, role?: 'researcher' | 'admin') => {
    const { rows } = await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email])
    if (role) await db.query('insert into public.staff_roles values ($1, $2)', [rows[0].id, role])
    return rows[0].id
  }
  const as = (id: string): Claims => ({ sub: id, role: 'authenticated' })
  const call = <T = unknown>(c: Claims, fn: string, args: Record<string, unknown> = {}) => callRpc(db, c, fn, args) as Promise<T>
  return { db, user, as, call, service: { role: 'service_role' } as Claims, anon: { role: 'anon' } as Claims }
}
