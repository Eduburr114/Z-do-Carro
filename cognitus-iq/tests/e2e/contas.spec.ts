import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { setup, takeTest } from './responder'

const PASS = 'demonstracao-local'
async function login(page: Page, who: string, to = '/meus-dados') {
  await page.goto(`/entrar?voltar=${to}`)
  await page.getByLabel('E-mail').fill(`${who}@demo.invalid`)
  await page.getByLabel('Senha', { exact: true }).fill(PASS)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL((u) => u.pathname === to)
}

test('conta: criar, consentir, avaliar, continuar depois, exportar e excluir', async ({ page }) => {
  await page.goto('/criar-conta')
  const mail = `nova-${Date.now()}@demo.invalid`
  await page.getByLabel('E-mail').fill(mail)
  await page.getByLabel('Senha', { exact: true }).fill('uma-senha-longa')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await page.waitForURL('**/meus-dados**')
  await page.getByRole('button', { name: 'Li o termo e aceito participar' }).click()
  await page.getByLabel('Escolaridade concluída').selectOption('superior')
  await page.getByRole('button', { name: 'Salvar informações' }).click()
  await expect(page.getByText('Informações salvas.')).toBeVisible()
  await expect(page.getByLabel('Escolaridade concluída')).toHaveValue('superior')
  await page.getByLabel('Teste', { exact: true }).fill('Teste fictício')
  await page.getByLabel('Pontuação').fill('104,5')
  await page.getByLabel('Ano').fill('2024')
  await page.getByRole('button', { name: 'Adicionar resultado' }).click()
  await expect(page.getByText('Teste fictício: 104.5 (2024)')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])

  await setup(page)
  await takeTest(page, (n) => n % 3 !== 0)
  await page.waitForURL(/\/resultado\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { name: 'Seu resultado experimental' })).toBeVisible()
  const result = page.url()

  // segunda avaliação, interrompida e retomada
  await page.goto('/meus-dados')
  await expect(page.getByRole('link', { name: 'Ver resultado' })).toBeVisible()
  await setup(page)
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await page.getByRole('button', { name: 'Pular o exemplo' }).click()
  await expect(page.getByText(/questão 1 de até/)).toBeVisible()
  await page.goto('/meus-dados')
  await page.getByRole('link', { name: 'Continuar' }).click()
  await expect(page.getByText(/questão 1 de até/)).toBeVisible()

  await page.goto('/meus-dados')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Baixar arquivo' }).click()])
  const data = JSON.parse(await readFile(await file.path(), 'utf8'))
  expect(data.sessions).toHaveLength(2)
  expect(data.sessions[0].responses.length).toBeGreaterThan(20)

  // outra pessoa não vê o resultado
  const other = await page.context().browser()!.newContext({ baseURL: new URL(result).origin })
  const p2 = await other.newPage()
  await login(p2, 'pessoa')
  expect((await p2.goto(result))!.status()).toBe(404)
  expect((await p2.goto('/pesquisa'))!.status()).toBe(404)
  expect((await p2.request.get('/api/pesquisa/exportar')).status()).toBe(403)
  await other.close()

  await page.getByLabel(/Digite EXCLUIR/).fill('excluir')
  await page.getByRole('button', { name: 'Excluir a conta e os dados' }).click()
  await page.waitForURL('**/?conta=excluida')
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(mail)
  await page.getByLabel('Senha', { exact: true }).fill('uma-senha-longa')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible()
})

test('pesquisa: exportar, importar calibração e exigir segundo responsável', async ({ page, browser, baseURL }) => {
  await login(page, 'admin', '/pesquisa')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
  const csv = await (await page.request.get('/api/pesquisa/exportar')).text()
  expect(csv.split('\n')[0]).toContain('research_id')
  expect(csv).not.toContain('@')

  const bank = JSON.parse(await readFile('data/item-bank.json', 'utf8'))
  const file = JSON.stringify({ bankVersion: bank.version, source: 'dados simulados', participants: 10, items: [], norms: [], dif: [] })
  await page.getByLabel('Arquivo calibracao.json').setInputFiles({ name: 'calibracao.json', mimeType: 'application/json', buffer: Buffer.from(file) })
  await page.getByRole('button', { name: 'Importar calibração' }).click()
  await expect(page.getByText('Outro administrador precisa decidir.')).toBeVisible()

  const second = await browser.newContext({ baseURL })
  const p2 = await second.newPage()
  await login(p2, 'admin2', '/pesquisa')
  p2.on('dialog', (d) => d.accept())
  await p2.getByRole('button', { name: 'Aprovar e pôr em uso' }).click()
  await expect(p2.getByText('Só calibrações com dados reais podem entrar em uso.')).toBeVisible()
  await p2.getByRole('button', { name: 'Recusar' }).click()
  await expect(p2.getByText('Recusada')).toBeVisible()

  await p2.getByRole('link', { name: 'LOG-1-01' }).click()
  await expect(p2.getByText(/Gabarito:/)).toBeVisible()
  await p2.getByLabel('Justificativa').fill('Verificação do fluxo de revisão')
  await p2.getByRole('button', { name: 'Registrar decisão' }).click()
  await expect(p2.getByText('Situação alterada.')).toBeVisible()
  await second.close()
})

test('recuperação de senha pelo link do e-mail', async ({ page, request }) => {
  await page.goto('/recuperar')
  await page.getByLabel('E-mail').fill('pesquisa@demo.invalid')
  await page.getByRole('button', { name: 'Enviar link' }).click()
  await expect(page.getByText(/você receberá um link/)).toBeVisible()
  const { link } = await (await request.get('http://127.0.0.1:54421/auth/v1/local/outbox?email=pesquisa@demo.invalid', { headers: { apikey: 'sb_publishable_local_somente_desenvolvimento' } })).json()
  await page.goto(link)
  await page.waitForURL('**/nova-senha')
  await page.getByLabel('Nova senha').fill('outra-senha-longa')
  await page.getByRole('button', { name: 'Salvar senha' }).click()
  await page.waitForURL('**/meus-dados')
  await expect(page.getByRole('link', { name: 'Abrir a área de pesquisa' })).toBeVisible()
})
