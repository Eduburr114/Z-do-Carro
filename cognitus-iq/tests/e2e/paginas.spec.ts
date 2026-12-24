import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const path of ['/', '/metodologia', '/privacidade', '/avaliacao', '/resultado'])
  for (const scheme of ['light', 'dark'] as const)
    test(`${path} em modo ${scheme}: sem violação de acessibilidade nem rolagem horizontal`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      for (const width of [360, 820, 1280]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path)
        await page.getByRole('heading', { level: 1 }).waitFor()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      }
      await page.waitForTimeout(250)
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
    })

test('a demonstração da página inicial estreita o intervalo', async ({ page }) => {
  await page.goto('/')
  const width = async () => { const m = (await page.getByText(/margem de \d/).innerText()).match(/margem de ([\d,]+) a ([\d,]+)/)!; return Number(m[2].replace(',', '.')) - Number(m[1].replace(',', '.')) }
  await page.getByRole('button', { name: 'Acertou' }).click()
  const first = await width()
  for (const b of ['Errou', 'Acertou', 'Errou', 'Acertou', 'Errou']) await page.getByRole('button', { name: b }).click()
  expect(await width()).toBeLessThan(first)
})

test('cabeçalhos de segurança, tema e contas desligadas', async ({ page }) => {
  const r = await page.goto('/')
  expect(r!.headers()['content-security-policy']).toMatch(/script-src 'self' 'nonce-/)
  const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.getByRole('button', { name: /modo claro e escuro/ }).click()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(before)
  expect((await page.goto('/entrar'))!.status()).toBe(404)
})

test('a API recusa outra origem e estado adulterado', async ({ request, baseURL }) => {
  const data = { mode: 'express', age: 30, extended: false, consent: true }
  expect((await request.post('/api/session', { data, headers: { origin: 'https://exemplo.invalid' } })).status()).toBe(403)
  const ok = await request.post('/api/session', { data, headers: { origin: baseURL! } })
  const { ref } = (await ok.json()) as { ref: string }
  const bad = ref.slice(0, -4) + (ref.endsWith('AAAA') ? 'BBBB' : 'AAAA')
  expect((await request.post('/api/session/act', { data: { ref: bad, action: { type: 'begin' } }, headers: { origin: baseURL! } })).status()).toBe(409)
  expect((await request.post('/api/report', { data: { ref }, headers: { origin: baseURL! } })).status()).toBe(409)
})
