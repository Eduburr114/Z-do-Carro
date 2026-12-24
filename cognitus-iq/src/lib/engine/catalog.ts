import 'server-only'
import raw from '../../../data/item-bank.json'
import { DOMAINS, type Catalog, type Domain, type Item, type Norm } from './types'

type RawItem = Omit<Item, 'params' | 'active'> & { params: { a: number; b: number; c: number; status: string } }
const bank = raw as unknown as { version: string; items: RawItem[] }

export const BANK_VERSION = bank.version

/** [id, a, b, c, origem, situação] — como devolvido por engine_parameters() */
export type ParamRow = [string, number, number, number, 'provisional' | 'calibrated', 'active' | 'under_review' | 'retired']

/** Conteúdo do repositório + parâmetros e situação do banco, quando houver. */
export function buildCatalog(rows?: ParamRow[], norms: Norm[] = []): Catalog {
  const over = new Map(rows?.map((r) => [r[0], r]))
  const items = new Map<string, Item>()
  const byDomain = Object.fromEntries(DOMAINS.map((d) => [d, [] as Item[]])) as Record<Domain, Item[]>
  for (const r of bank.items) {
    const o = over.get(r.id)
    const item: Item = {
      ...r,
      params: o ? { a: o[1], b: o[2], c: o[3], calibrated: o[4] === 'calibrated' } : { a: r.params.a, b: r.params.b, c: r.params.c, calibrated: false },
      active: rows ? o?.[5] === 'active' : true,
    }
    items.set(item.id, item)
    byDomain[item.domain].push(item)
  }
  return { bankVersion: bank.version, items, byDomain, norms }
}
