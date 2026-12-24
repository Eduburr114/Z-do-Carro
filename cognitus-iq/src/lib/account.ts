import 'server-only'
import type { Mode } from '@/lib/engine/types'
import { rpc, userClient } from '@/lib/supabase/server'

export type Purpose = 'assessment' | 'research'
export type Role = 'researcher' | 'admin'
export type Account = {
  role: Role | null
  consents: Partial<Record<Purpose, string>>
  demographics: { sex: string | null; education: string | null; region: string | null; nativeLanguage: string | null } | null
  externalScores: { instrument: string; score: number; year: number }[]
  sessions: { id: string; mode: Mode; status: 'open' | 'completed' | 'abandoned'; startedAt: string; completedAt: string | null; kind: 'experimental' | 'normed' | null }[]
}

export const account = async () => rpc<Account>(await userClient(), 'my_account')
export const consentDocuments = async () => rpc<Record<Purpose, { version: string; body: string; sha256: string }>>(await userClient(), 'consent_documents_current')
