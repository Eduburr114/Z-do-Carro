import { z } from 'zod'
import { handle, storeFor } from '@/lib/api'
import { view } from '@/lib/engine/session'

const schema = z.object({ mode: z.enum(['express', 'complete', 'advanced']), age: z.number().int().min(18).max(120), extended: z.boolean(), consent: z.literal(true) })

export const POST = (req: Request) =>
  handle(req, schema, async ({ mode, age, extended }) => {
    const store = await storeFor(null)
    const { ref, state } = await store.create({ mode, age, extended })
    return { ref, view: view(state, await store.catalog()) }
  })
