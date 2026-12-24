import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BANK_VERSION, buildCatalog, type ParamRow } from '@/lib/engine/catalog'
import { buildReport } from '@/lib/engine/report'
import { answer, begin, createState, isDone } from '@/lib/engine/session'
import type { Norm } from '@/lib/engine/types'
import { setup } from './harness'

let t: Awaited<ReturnType<typeof setup>>
let ana: string, bia: string, pesq: string, adm1: string, adm2: string

beforeAll(async () => {
  t = await setup('cognitus_teste')
  ana = await t.user('ana@demo.invalid')
  bia = await t.user('bia@demo.invalid')
  pesq = await t.user('pesq@demo.invalid', 'researcher')
  adm1 = await t.user('adm1@demo.invalid', 'admin')
  adm2 = await t.user('adm2@demo.invalid', 'admin')
})
afterAll(() => t.db.end())

const cat = buildCatalog()
const newState = () => createState({ mode: 'express', seed: 1, age: 30, extended: false, seen: [], bankVersion: BANK_VERSION, now: 0 })
const create = (u: string) => t.call<string>(t.service, 'engine_create_session', { p_user: u, p_mode: 'express', p_age: 30, p_extended: false, p_bank_version: BANK_VERSION, p_state: newState() })

/** Percorre uma avaliação inteira gravando cada passo, como faz a API. */
async function complete(u: string) {
  const id = await create(u)
  let s = newState(), version = 1, now = 0
  while (!isDone(s)) {
    let r = null
    if (!s.pending) s = begin(s, cat, now)
    else { now += 3000; const i = cat.items.get(s.pending.i)!; const o = answer(s, cat, { itemId: i.id, answer: i.key, rtMs: 2000, blurs: 0 }, now); s = o.state; r = o.response }
    version = await t.call<number>(t.service, 'engine_save_session', { p_user: u, p_session: id, p_version: version, p_state: s, p_response: r, p_report: isDone(s) ? buildReport(s, cat, now) : null })
  }
  return id
}

describe('acesso', () => {
  it('nenhuma tabela é legível ou gravável pelos papéis da API, e todas têm RLS', async () => {
    const { rows } = await t.db.query(`select tablename, rowsecurity from pg_tables where schemaname = 'public'`)
    expect(rows.length).toBeGreaterThan(12)
    expect(rows.filter((r) => !r.rowsecurity)).toEqual([])
    const p = await t.db.query(`select grantee, table_name from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')`)
    expect(p.rows).toEqual([])
  })
  it('só as funções previstas são executáveis, e todas fixam o search_path', async () => {
    const q = async (role: string) => (await t.db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege($1, oid, 'execute') order by 1`, [role])).rows.map((r) => r.proname)
    expect(await q('anon')).toEqual(['consent_documents_current'])
    expect((await q('authenticated')).filter((f) => f.startsWith('engine_'))).toEqual([])
    expect((await q('service_role')).every((f) => f.startsWith('engine_'))).toBe(true)
    const open = await t.db.query(`select proname from pg_proc where pronamespace in ('public'::regnamespace, 'internal'::regnamespace) and not coalesce(proconfig::text like '%search_path=%', false)`)
    expect(open.rows).toEqual([])
  })
  it('quem não é da equipe não acessa pesquisa nem administração', async () => {
    for (const [fn, args] of [['research_overview', {}], ['research_export', {}], ['research_export_external', {}], ['research_import_calibration', { p_payload: {} }], ['admin_set_role', { p_email: 'ana@demo.invalid', p_role: 'admin' }]] as const)
      await expect(t.call(t.as(ana), fn, args), fn).rejects.toMatchObject({ code: '42501' })
    await expect(t.call(t.as(pesq), 'admin_set_role', { p_email: 'ana@demo.invalid', p_role: 'admin' })).rejects.toMatchObject({ code: '42501' })
    await expect(t.call(t.anon, 'my_account')).rejects.toMatchObject({ code: '42501' })
  })
  it('os 400 itens do banco correspondem ao arquivo', async () => {
    const r = await t.call<{ items: ParamRow[]; norms: Norm[] }>(t.service, 'engine_parameters')
    expect(r.items).toHaveLength(400)
    expect(r.norms).toEqual([])
    for (const x of r.items) expect(x.slice(0, 5)).toEqual([x[0], cat.items.get(x[0])!.params.a, cat.items.get(x[0])!.params.b, cat.items.get(x[0])!.params.c, 'provisional'])
  })
})

describe('sessão', () => {
  it('exige consentimento, isola pessoas e detecta gravação concorrente', async () => {
    await expect(create(ana)).rejects.toThrow('aceitar o termo')
    await t.call(t.as(ana), 'save_consent', { p_purpose: 'assessment', p_granted: true })
    const id = await create(ana)
    await expect(t.call(t.service, 'engine_load_session', { p_user: bia, p_session: id })).rejects.toThrow('não encontrada')
    const save = (v: number) => t.call(t.service, 'engine_save_session', { p_user: ana, p_session: id, p_version: v, p_state: newState() })
    expect(await save(1)).toBe(2)
    await expect(save(1)).rejects.toMatchObject({ code: '40001' })
  })
  it('grava respostas e um relatório imutável, visível só à própria pessoa', async () => {
    const id = await complete(ana)
    const r = await t.call<{ kind: string; iq: null }>(t.as(ana), 'my_result', { p_session: id })
    expect(r).toMatchObject({ kind: 'experimental', iq: null })
    await expect(t.call(t.as(bia), 'my_result', { p_session: id })).rejects.toThrow('não encontrado')
    await expect(t.call(t.service, 'engine_save_session', { p_user: ana, p_session: id, p_version: 99, p_state: {} })).rejects.toThrow()
    const seen = await t.call<string[]>(t.service, 'engine_seen_items', { p_user: ana })
    expect(seen.length).toBeGreaterThan(20)
    const mine = JSON.stringify(await t.call(t.as(ana), 'export_my_data'))
    expect(mine).toContain('"responses"')
    expect(mine).not.toMatch(/"(state|seed|key|params)"/)
  })
  it('limita avaliações por dia', async () => {
    for (let i = 0; i < 3; i++) await create(ana)
    await expect(create(ana)).rejects.toThrow('Limite de 5')
  })
})

describe('pesquisa e LGPD', () => {
  type Row = Record<string, unknown>
  it('só exporta quem consentiu, com pseudônimo e sem identificadores', async () => {
    expect(await t.call<Row[]>(t.as(pesq), 'research_export')).toEqual([])
    await expect(t.call(t.as(ana), 'save_demographics', { p_sex: 'F', p_education: '', p_region: 'NE', p_native_language: 'pt' })).rejects.toThrow('consentimento de pesquisa')
    await t.call(t.as(ana), 'save_consent', { p_purpose: 'research', p_granted: true })
    await t.call(t.as(ana), 'save_demographics', { p_sex: 'F', p_education: '', p_region: 'NE', p_native_language: 'pt' })
    await t.call(t.as(ana), 'add_external_score', { p_instrument: 'Instrumento X', p_score: 110, p_year: 2024 })
    const rows = await t.call<Row[]>(t.as(pesq), 'research_export')
    expect(rows.length).toBeGreaterThan(20)
    expect(rows[0]).toMatchObject({ sex: 'F', education: null, region: 'NE', age_years: 30 })
    const text = JSON.stringify(rows)
    expect(text).not.toContain(ana)
    expect(text).not.toContain('@')
    expect(Object.keys(rows[0])).not.toEqual(expect.arrayContaining(['created_at']))
    const page = await t.call<Row[]>(t.as(pesq), 'research_export', { p_after: rows[4].id, p_limit: 3 })
    expect(page.map((r) => r.id)).toEqual(rows.slice(5, 8).map((r) => r.id))
  })
  it('revogar retira das exportações e apaga pseudônimo e dados demográficos', async () => {
    await t.call(t.as(ana), 'save_consent', { p_purpose: 'research', p_granted: false })
    expect(await t.call(t.as(pesq), 'research_export')).toEqual([])
    expect(await t.call(t.as(pesq), 'research_export_external')).toEqual([])
    expect((await t.db.query('select 1 from participants where user_id = $1', [ana])).rows).toEqual([])
  })
  it('excluir a conta apaga tudo o que é da pessoa', async () => {
    const cai = await t.user('cai@demo.invalid')
    await t.call(t.as(cai), 'save_consent', { p_purpose: 'assessment', p_granted: true })
    const id = await complete(cai)
    await t.db.query('delete from auth.users where id = $1', [cai])
    for (const q of ['select 1 from sessions where id = $1', 'select 1 from responses where session_id = $1', 'select 1 from results where session_id = $1']) expect((await t.db.query(q, [id])).rows).toEqual([])
    expect((await t.db.query('select 1 from consents where user_id = $1', [cai])).rows).toEqual([])
  })
  it('o hash do termo confere com o texto', async () => {
    const d = await t.call<Record<string, { body: string; sha256: string }>>(t.anon, 'consent_documents_current')
    for (const k of ['assessment', 'research']) expect(d[k].sha256).toBe(createHash('sha256').update(d[k].body).digest('hex'))
  })
})

describe('calibração', () => {
  // Valores FICTÍCIOS, só para exercitar o fluxo de aprovação.
  const payload = (source: string) => ({
    bankVersion: BANK_VERSION, source, participants: 900,
    items: [
      { itemId: 'LOG-3-01', status: 'calibrated', n: 800, a: 1.1, b: 0.2, c: 0.18, seA: 0.1, seB: 0.1, seC: 0.03, flags: [] },
      { itemId: 'LOG-3-02', status: 'provisional', n: 50, a: 0.3, b: 0.2, c: 0.18, seA: 0.1, seB: 0.9, seC: 0.03, flags: ['x'] },
    ],
    dif: [{ itemId: 'VER-2-01', class: 'C' }],
    norms: [{ mode: 'complete', ageMin: 25, ageMax: 34, n: 250, sufficient: true, scales: { global: { mean: 0, sd: 0.7 } } }, { mode: 'express', ageMin: 25, ageMax: 34, n: 60, sufficient: false, scales: {} }],
  })
  it('recusa arquivo de outra versão do banco e dados simulados', async () => {
    await expect(t.call(t.as(pesq), 'research_import_calibration', { p_payload: { ...payload('dados reais'), bankVersion: 'outra' } })).rejects.toThrow('outra versão')
    const id = await t.call(t.as(pesq), 'research_import_calibration', { p_payload: payload('SIMULADO') })
    await expect(t.call(t.as(adm1), 'research_decide_calibration', { p_id: id, p_approve: true })).rejects.toThrow('dados reais')
  })
  it('exige administrador diferente de quem importou; aprovação aplica só o que é suficiente', async () => {
    const id = await t.call(t.as(adm1), 'research_import_calibration', { p_payload: payload('dados reais') })
    await expect(t.call(t.as(pesq), 'research_decide_calibration', { p_id: id, p_approve: true })).rejects.toMatchObject({ code: '42501' })
    await expect(t.call(t.as(adm1), 'research_decide_calibration', { p_id: id, p_approve: true })).rejects.toThrow('não pode aprová-la')
    await t.call(t.as(adm2), 'research_decide_calibration', { p_id: id, p_approve: true })
    const r = await t.call<{ items: ParamRow[]; norms: Norm[] }>(t.service, 'engine_parameters')
    const by = Object.fromEntries(r.items.map((x) => [x[0], x]))
    expect(by['LOG-3-01']).toEqual(['LOG-3-01', 1.1, 0.2, 0.18, 'calibrated', 'active'])
    expect(by['LOG-3-02'][4]).toBe('provisional')
    expect(by['VER-2-01'][5]).toBe('under_review')
    expect(r.norms).toHaveLength(1)
    const c = buildCatalog(r.items, r.norms)
    expect(c.items.get('VER-2-01')!.active).toBe(false)
    expect(c.items.get('LOG-3-01')!.params.calibrated).toBe(true)
  })
})
