import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from 'node:crypto'
import { BANK_VERSION, buildCatalog, type ParamRow } from '@/lib/engine/catalog'
import { createState, EngineError, type ResponseRecord } from '@/lib/engine/session'
import type { Catalog, EngineState, Mode, Norm, Report } from '@/lib/engine/types'
import { sessionSecret } from '@/lib/env'
import { rpc, serviceClient } from '@/lib/supabase/server'

export type Loaded = { state: EngineState; version: number; closed: boolean }
export type NewSession = { mode: Mode; age: number; extended: boolean }

/** Onde vive o estado de uma avaliação. `ref` identifica a sessão para o navegador. */
export interface Store {
  catalog(): Promise<Catalog>
  create(o: NewSession): Promise<{ ref: string; state: EngineState }>
  load(ref: string): Promise<Loaded>
  /** Devolve o `ref` a usar daqui em diante. */
  save(ref: string, prev: Loaded, state: EngineState, response: ResponseRecord | null, report: Report | null): Promise<string>
}

const fresh = (o: NewSession, seen: string[]) => createState({ ...o, seen, seed: randomInt(2 ** 32 - 1), bankVersion: BANK_VERSION, now: Date.now() })

function sameBank(state: EngineState) {
  if (state.bankVersion !== BANK_VERSION) throw new EngineError('O banco de questões foi atualizado. Comece uma nova avaliação.')
}

// ---------------------------------------------------------------- demonstração: estado cifrado, nada guardado

const TTL = 24 * 3600 * 1000
const key = () => createHash('sha256').update(`cognitus-sealed:${sessionSecret()}`).digest()

export function seal(state: EngineState): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([c.update(JSON.stringify(state), 'utf8'), c.final()])
  return 'd.' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}

export function unseal(ref: string): EngineState {
  try {
    const raw = Buffer.from(ref.slice(2), 'base64url')
    const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 })
    d.setAuthTag(raw.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')) as EngineState
  } catch {
    throw new EngineError('Sessão inválida. Comece uma nova avaliação.')
  }
}

let demoCatalog: Catalog | undefined

export const sealedStore: Store = {
  catalog: async () => (demoCatalog ??= buildCatalog()),
  create: async (o) => {
    const state = fresh(o, [])
    return { ref: seal(state), state }
  },
  load: async (ref) => {
    const state = unseal(ref)
    if (Date.now() - state.startedAt > TTL) throw new EngineError('Esta demonstração expirou. Comece outra.')
    sameBank(state)
    return { state, version: 0, closed: false }
  },
  save: async (_ref, _prev, state) => seal(state),
}

// ---------------------------------------------------------------- com conta: Supabase

let cached: { at: number; catalog: Catalog } | undefined

export function supabaseStore(userId: string): Store {
  const db = serviceClient()
  return {
    async catalog() {
      if (!cached || Date.now() - cached.at > 60_000) {
        const p = await rpc<{ items: ParamRow[]; norms: Norm[] }>(db, 'engine_parameters')
        cached = { at: Date.now(), catalog: buildCatalog(p.items, p.norms) }
      }
      return cached.catalog
    },
    async create(o) {
      const state = fresh(o, await rpc<string[]>(db, 'engine_seen_items', { p_user: userId }))
      const id = await rpc<string>(db, 'engine_create_session', { p_user: userId, p_mode: o.mode, p_age: o.age, p_extended: o.extended, p_bank_version: BANK_VERSION, p_state: state })
      return { ref: `s.${id}`, state }
    },
    async load(ref) {
      const r = await rpc<{ state: EngineState; version: number; status: string }>(db, 'engine_load_session', { p_user: userId, p_session: ref.slice(2) })
      if (r.status !== 'completed') sameBank(r.state)
      return { state: r.state, version: r.version, closed: r.status !== 'open' }
    },
    async save(ref, prev, state, response, report) {
      await rpc(db, 'engine_save_session', { p_user: userId, p_session: ref.slice(2), p_version: prev.version, p_state: state, p_response: response, p_report: report })
      return ref
    },
  }
}
