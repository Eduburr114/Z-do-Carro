import { z } from 'zod'
import { handle, refSchema, storeFor } from '@/lib/api'
import { buildReport } from '@/lib/engine/report'
import { EngineError, isDone } from '@/lib/engine/session'
import { rpc, userClient } from '@/lib/supabase/server'

export const POST = (req: Request) =>
  handle(req, z.object({ ref: refSchema }), async ({ ref }) => {
    // Com conta, o relatório é o que foi gravado ao terminar; nunca é recalculado.
    if (ref.startsWith('s.')) return rpc(await userClient(), 'my_result', { p_session: ref.slice(2) })
    const store = await storeFor(ref)
    const { state } = await store.load(ref)
    if (!isDone(state)) throw new EngineError('A avaliação ainda não terminou.')
    return buildReport(state, await store.catalog(), Date.now())
  })
