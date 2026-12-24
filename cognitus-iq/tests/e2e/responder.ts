import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { PublicItem, View } from '../../src/lib/engine/types'

type BankItem = { id: string; key: number | string | number[]; format: string }
const bank = new Map((JSON.parse(readFileSync('data/item-bank.json', 'utf8')).items as BankItem[]).map((i) => [i.id, i]))
export const SECRET = /"(explanation|key|params|level|family|theta|correct|expectedSeconds)"/

/**
 * Faz a avaliação inteira pela interface. `right(n)` diz se a n-ésima questão deve ser acertada.
 * Também confere que nenhuma resposta do servidor traz gabarito, nível ou estimativa.
 */
export async function takeTest(page: Page, right: (n: number) => boolean, onItem?: (item: PublicItem) => Promise<void>) {
  let view: View | null = null
  let serial = 0
  page.on('response', async (r) => {
    if (r.request().method() !== 'POST' || !new URL(r.url()).pathname.startsWith('/api/session') || r.status() !== 200) return
    const text = await r.text()
    expect(text).not.toMatch(SECRET)
    view = (JSON.parse(text) as { view: View }).view
    serial++
  })
  const wait = async (from: number) => { await expect.poll(() => serial, { timeout: 20_000, intervals: [30] }).toBeGreaterThan(from) }
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await wait(0)
  for (let n = 0; ; ) {
    const v = view as View | null
    if (!v || v.phase === 'done') break
    const at = serial
    if (v.phase === 'intro') {
      await page.getByRole('button', { name: 'Pular o exemplo' }).click()
      await wait(at)
      continue
    }
    const { item } = v
    const key = bank.get(item.id)!.key
    if (onItem) await onItem(item)
    const ok = right(n++)
    const c = item.content
    if (c.type === 'digits' || c.type === 'cells' || c.type === 'updating') {
      await page.getByRole('button', { name: 'Mostrar sequência' }).click()
      const skip = page.getByRole('button', { name: 'Não sei' })
      await skip.waitFor({ timeout: 60_000 })
      if (!ok) await skip.click()
      else if (c.type === 'cells') {
        for (const k of key as number[]) await page.getByRole('button', { name: `Linha ${Math.floor(k / c.grid) + 1}, coluna ${(k % c.grid) + 1}`, exact: true }).click()
        await page.getByRole('button', { name: 'Confirmar' }).click()
      } else {
        await page.getByRole('textbox').fill(String(key))
        await page.getByRole('button', { name: 'Confirmar' }).click()
      }
    } else if (item.deadlineSeconds !== null) {
      const total = 'options' in c && c.options ? c.options.length : 2
      await page.getByRole('group', { name: 'Respostas' }).getByRole('button').nth(ok ? (key as number) : ((key as number) + 1) % total).click()
    } else if (!ok) await page.getByRole('button', { name: 'Não sei' }).click()
    else if (item.format === 'number') {
      await page.getByRole('textbox').fill(String(key))
      await page.getByRole('button', { name: 'Confirmar' }).click()
    } else {
      await page.keyboard.press(String((key as number) + 1))
      await page.getByRole('button', { name: 'Confirmar' }).click()
    }
    await wait(at)
  }
}

export async function setup(page: Page, mode: 'Expressa' | 'Completa' | 'Avançada' = 'Expressa', age = '34') {
  await page.goto('/avaliacao')
  await page.getByText(mode, { exact: true }).click()
  await page.getByLabel('Sua idade').fill(age)
  await page.getByRole('checkbox', { name: /quero continuar|concordo com ele/ }).check()
}
