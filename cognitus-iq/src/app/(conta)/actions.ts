'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { currentUser, rpc, RpcFailure, serviceClient, userClient } from '@/lib/supabase/server'

export type FormState = { error?: string; ok?: string } | null
type Action = (prev: FormState, form: FormData) => Promise<FormState>

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const email = z.email().max(254)
/** Só caminhos deste site: evita redirecionar para fora. */
const back = (v: string) => (/^\/(?![/\\])[\w/?=&.-]*$/.test(v) ? v : '/avaliacao')

async function origin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '')
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`
}

/** Executa uma RPC da pessoa e devolve uma mensagem que ela possa entender. */
async function run(fn: string, args: Record<string, unknown>, ok: string, path = '/meus-dados'): Promise<FormState> {
  try {
    await rpc(await userClient(), fn, args)
  } catch (e) {
    if (e instanceof RpcFailure) return { error: e.message }
    throw e
  }
  revalidatePath(path)
  return { ok }
}

export const signIn: Action = async (_, f) => {
  const mail = email.safeParse(text(f, 'email').toLowerCase())
  if (!mail.success) return { error: 'Confira o e-mail.' }
  const { error } = await (await userClient()).auth.signInWithPassword({ email: mail.data, password: String(f.get('password') ?? '') })
  if (error) return { error: error.code === 'email_not_confirmed' ? 'Confirme seu e-mail pelo link que enviamos e entre de novo.' : error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : 'E-mail ou senha incorretos.' }
  redirect(back(text(f, 'voltar')))
}

const password = z.string().min(10).max(72)
const WEAK = 'A senha precisa ter de 10 a 72 caracteres.'

export const signUp: Action = async (_, f) => {
  const mail = email.safeParse(text(f, 'email').toLowerCase())
  const pass = password.safeParse(f.get('password'))
  if (!mail.success) return { error: 'Confira o e-mail.' }
  if (!pass.success) return { error: WEAK }
  const { data, error } = await (await userClient()).auth.signUp({ email: mail.data, password: pass.data, options: { emailRedirectTo: `${await origin()}/auth/confirmar` } })
  if (error && error.code !== 'user_already_exists') return { error: error.code === 'weak_password' ? 'Escolha uma senha mais forte.' : 'Não foi possível criar a conta. Tente de novo em instantes.' }
  if (data.session) redirect('/meus-dados?novo=1')
  // Mesma resposta para e-mail novo ou já cadastrado: não revela quem tem conta.
  return { ok: 'Enviamos um link para o seu e-mail. Abra-o para ativar a conta. Se você já tinha conta, entre com sua senha ou recupere-a.' }
}

export async function signOut() {
  await (await userClient()).auth.signOut({ scope: 'local' })
  redirect('/')
}

export const recover: Action = async (_, f) => {
  const mail = email.safeParse(text(f, 'email').toLowerCase())
  if (!mail.success) return { error: 'Confira o e-mail.' }
  await (await userClient()).auth.resetPasswordForEmail(mail.data, { redirectTo: `${await origin()}/auth/confirmar` })
  return { ok: 'Se houver uma conta com este e-mail, você receberá um link para criar outra senha.' }
}

export const newPassword: Action = async (_, f) => {
  const pass = password.safeParse(f.get('password'))
  if (!pass.success) return { error: WEAK }
  const db = await userClient()
  const { error } = await db.auth.updateUser({ password: pass.data })
  if (error) return { error: error.code === 'same_password' ? 'Escolha uma senha diferente da atual.' : 'O link expirou. Peça outro em Recuperar senha.' }
  await db.auth.signOut({ scope: 'others' })
  redirect('/meus-dados')
}

export const setConsent: Action = async (_, f) => {
  const purpose = text(f, 'purpose')
  const granted = text(f, 'granted') === 'sim'
  return run('save_consent', { p_purpose: purpose, p_granted: granted }, granted ? 'Consentimento registrado.' : 'Consentimento retirado.')
}

export const saveDemographics: Action = async (_, f) =>
  run('save_demographics', { p_sex: text(f, 'sex'), p_education: text(f, 'education'), p_region: text(f, 'region'), p_native_language: text(f, 'nativeLanguage') }, 'Informações salvas.')

export const addExternalScore: Action = async (_, f) => {
  const score = Number(text(f, 'score').replace(',', '.'))
  const year = Number(text(f, 'year'))
  const instrument = text(f, 'instrument')
  if (instrument.length < 2 || instrument.length > 80) return { error: 'Informe o nome do teste.' }
  if (!text(f, 'score') || !Number.isFinite(score) || score < 0 || score > 1000) return { error: 'Confira a pontuação.' }
  if (!Number.isInteger(year) || year < 1980 || year > new Date().getFullYear()) return { error: 'Confira o ano.' }
  return run('add_external_score', { p_instrument: instrument, p_score: score, p_year: year }, 'Resultado adicionado.')
}

export const deleteAccount: Action = async (_, f) => {
  const user = await currentUser()
  if (!user) redirect('/entrar')
  if (text(f, 'confirm').toUpperCase() !== 'EXCLUIR') return { error: 'Digite EXCLUIR para confirmar.' }
  const { error } = await serviceClient().auth.admin.deleteUser(user.id)
  if (error) {
    console.error(`exclusão de conta: ${error.message}`)
    return { error: 'Não foi possível excluir a conta. Tente de novo em instantes.' }
  }
  await (await userClient()).auth.signOut({ scope: 'local' })
  redirect('/?conta=excluida')
}
