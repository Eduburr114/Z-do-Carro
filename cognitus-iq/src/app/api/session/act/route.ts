import { z } from 'zod'
import { handle, refSchema, storeFor } from '@/lib/api'
import { buildReport } from '@/lib/engine/report'
import { answer, begin, isDone, resume, view, type ResponseRecord } from '@/lib/engine/session'

const answerValue = z.union([z.number().int().min(-1e9).max(1e9), z.string().max(40), z.array(z.number().int().min(0).max(63)).max(40), z.null()])
const schema = z.object({
  ref: refSchema,
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('begin') }),
    z.object({ type: z.literal('resume') }),
    z.object({ type: z.literal('answer'), itemId: z.string().max(12), answer: answerValue, rtMs: z.number().min(0).max(1e8), blurs: z.number().int().min(0).max(100) }),
  ]),
})

export const POST = (req: Request) =>
  handle(req, schema, async ({ ref, action }) => {
    const store = await storeFor(ref)
    const [cat, prev] = await Promise.all([store.catalog(), store.load(ref)])
    if (isDone(prev.state) || prev.closed) return { ref, view: { phase: 'done' } }
    const now = Date.now()
    let state = prev.state
    let response: ResponseRecord | null = null
    if (action.type === 'begin') state = begin(state, cat, now)
    else if (action.type === 'resume') ({ state, response } = resume(state, cat, now))
    else ({ state, response } = answer(state, cat, action, now))
    const next = state === prev.state ? ref : await store.save(ref, prev, state, response, isDone(state) ? buildReport(state, cat, now) : null)
    const v = view(state, cat)
    return { ref: next, view: action.type === 'resume' && response && v.phase === 'item' ? { ...v, notice: 'replaced' } : v }
  })
