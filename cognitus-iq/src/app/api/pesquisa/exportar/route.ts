import { currentUser, rpc, RpcFailure, userClient } from '@/lib/supabase/server'

type Row = Record<string, string | number | boolean | null>
const cell = (v: Row[string]) => {
  const s = v === null || v === undefined ? '' : String(v)
  // aspas e separadores; o apóstrofo impede que planilhas executem texto como fórmula
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const RESPONSES = ['session_id', 'research_id', 'session_order', 'mode', 'age_years', 'extended_time', 'sex', 'education', 'region', 'native_language', 'item_id', 'domain', 'seq', 'correct', 'valid', 'rt_ms']
const EXTERNAL = ['research_id', 'instrument', 'score', 'year']

/** CSV pseudonimizado, enviado em blocos. A permissão é conferida no banco. */
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 })
  const external = new URL(req.url).searchParams.get('tipo') === 'externos'
  const db = await userClient()
  const cols = external ? EXTERNAL : RESPONSES
  const next = (after: number) => (external ? rpc<Row[]>(db, 'research_export_external') : rpc<Row[]>(db, 'research_export', { p_after: after, p_limit: 5000 }))
  let rows: Row[]
  try {
    rows = await next(0)
  } catch (e) {
    if (e instanceof RpcFailure) return Response.json({ error: e.message }, { status: e.code === '42501' ? 403 : 500 })
    throw e
  }
  let first = true
  const enc = new TextEncoder()
  const body = new ReadableStream({
    async pull(c) {
      if (first) c.enqueue(enc.encode(cols.join(',') + '\n'))
      first = false
      if (rows.length) c.enqueue(enc.encode(rows.map((r) => cols.map((k) => cell(r[k])).join(',')).join('\n') + '\n'))
      if (external || rows.length < 5000) return c.close()
      rows = await next(Number(rows[rows.length - 1].id))
    },
  })
  return new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${external ? 'externos' : 'respostas'}.csv"`, 'cache-control': 'no-store' } })
}
