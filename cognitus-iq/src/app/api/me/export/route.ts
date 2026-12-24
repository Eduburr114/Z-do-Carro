import { currentUser, rpc, userClient } from '@/lib/supabase/server'

/** Portabilidade (LGPD, art. 18, V). */
export async function GET() {
  if (!(await currentUser())) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 })
  const data = await rpc(await userClient(), 'export_my_data')
  return new Response(JSON.stringify(data, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="cognitus-iq-meus-dados.json"', 'cache-control': 'no-store' } })
}
