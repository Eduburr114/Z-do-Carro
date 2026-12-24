import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { setup, takeTest } from './responder'

test('demonstração completa: do preparo ao PDF', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await setup(page)
  const seen = new Set<string>()
  await takeTest(page, (n) => n % 2 === 0, async (item) => {
    if (seen.has(item.content.type)) return
    seen.add(item.content.type)
    await page.waitForTimeout(220) // fim da transição de entrada, que altera o contraste medido
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${item.id} ${v.id}: ${v.nodes[0].target}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${item.id}: rolagem horizontal`).toBeLessThanOrEqual(0)
  })
  await page.waitForURL('**/resultado')
  await expect(page.getByRole('heading', { name: 'Seu resultado experimental' })).toBeVisible()
  await expect(page.getByText('Não validado.')).toBeVisible()
  await expect(page.getByText('Por que não há QI neste relatório')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/QI \d|percentil \d/i)
  await page.locator('.recharts-scatter').first().waitFor()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar PDF' }).click()])
  const bytes = await readFile(await file.path())
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  expect(bytes.length).toBeGreaterThan(5000)
  expect(errors).toEqual([])
})

test('exemplo com retorno e retomada após recarregar', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await page.getByRole('button', { name: 'Fazer um exemplo' }).click()
  await page.getByText('Rui não está em casa.').click()
  await page.getByRole('button', { name: 'Conferir' }).click()
  await expect(page.getByRole('heading', { name: 'Certo.' })).toBeVisible()
  await page.getByRole('button', { name: 'Começar a seção' }).click()
  await expect(page.getByText(/questão 1 de até/)).toBeVisible()
  const stem = await page.locator('main p.font-serif').first().innerText()
  await page.reload()
  await expect(page.locator('main p.font-serif').first()).toHaveText(stem)
})

test('sem conexão: a resposta é preservada e reenviada', async ({ page, context }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await page.getByRole('button', { name: 'Pular o exemplo' }).click()
  await expect(page.getByText(/questão 1 de até/)).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Não sei' }).click()
  await expect(page.getByText(/Sem conexão/)).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByText(/questão 2 de até/)).toBeVisible()
})

test('menor de 18 anos e falta de consentimento impedem o início', async ({ page }) => {
  await page.goto('/avaliacao')
  await page.getByLabel('Sua idade').fill('17')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await expect(page.getByText('só para pessoas com 18 anos ou mais')).toBeVisible()
  await expect(page.getByText('Marque a caixa para continuar.')).toBeVisible()
  const r = await page.request.post('/api/session', { data: { mode: 'express', age: 17, extended: false, consent: true }, headers: { origin: new URL(page.url()).origin } })
  expect(r.status()).toBe(400)
})

test('sair da página durante uma sequência de memória troca a questão', async ({ page }) => {
  const item = (id: string) => ({ id, format: 'digits', deadlineSeconds: null, content: { type: 'digits', sequence: [3, 8, 1, 5], mode: 'forward', itemMs: 1000 } })
  const base = { phase: 'item', domain: 'MEM', index: 6, total: 8, number: 1, maxItems: 3, remainingSeconds: 120 }
  const actions: string[] = []
  await page.route('**/api/session', (r) => r.fulfill({ json: { ref: 'd.x', view: { ...base, item: item('MEM-1-01') } } }))
  await page.route('**/api/session/act', (r) => {
    actions.push(r.request().postDataJSON().action.type)
    return r.fulfill({ json: { ref: 'd.x', view: { ...base, item: item('MEM-1-02'), notice: 'replaced' } } })
  })
  await setup(page)
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await page.getByRole('button', { name: 'Mostrar sequência' }).click()
  await expect(page.getByText('3', { exact: true })).toBeVisible()
  const visibility = (hidden: boolean) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, hidden)
  await visibility(true)
  await visibility(false)
  await expect(page.getByText('A questão foi interrompida e trocada por outra.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mostrar sequência' })).toBeVisible()
  expect(actions).toEqual(['resume'])
})
