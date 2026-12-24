'use server'

import { revalidatePath } from 'next/cache'
import type { FormState } from '@/app/(conta)/actions'
import { rpc, RpcFailure, userClient } from '@/lib/supabase/server'

// A permissão de cada operação é conferida dentro da função do banco.
async function run(fn: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  try {
    await rpc(await userClient(), fn, args)
  } catch (e) {
    if (e instanceof RpcFailure) return { error: e.message }
    throw e
  }
  revalidatePath('/pesquisa')
  return { ok }
}
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

export async function setItemStatus(_: FormState, f: FormData): Promise<FormState> {
  return run('research_set_item_status', { p_item: text(f, 'item'), p_status: text(f, 'status'), p_reason: text(f, 'reason') }, 'Situação alterada.')
}

export async function importCalibration(_: FormState, f: FormData): Promise<FormState> {
  const file = f.get('file')
  if (!(file instanceof File) || file.size === 0) return { error: 'Escolha o arquivo calibracao.json.' }
  let payload: unknown
  try { payload = JSON.parse(await file.text()) } catch { return { error: 'O arquivo não é um JSON válido.' } }
  return run('research_import_calibration', { p_payload: payload }, 'Calibração importada como rascunho. Outro administrador precisa aprová-la.')
}

export async function decideCalibration(_: FormState, f: FormData): Promise<FormState> {
  const approve = text(f, 'approve') === 'sim'
  return run('research_decide_calibration', { p_id: text(f, 'id'), p_approve: approve }, approve ? 'Calibração em uso.' : 'Calibração recusada.')
}

export async function setRole(_: FormState, f: FormData): Promise<FormState> {
  return run('admin_set_role', { p_email: text(f, 'email'), p_role: text(f, 'role') || null }, 'Permissão alterada.')
}
