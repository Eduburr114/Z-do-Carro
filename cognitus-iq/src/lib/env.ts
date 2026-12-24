import 'server-only'

export const supabaseEnv = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return url && key ? { url, key } : null
}

export const accountsEnabled = () => supabaseEnv() !== null && !!process.env.SUPABASE_SECRET_KEY

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET
  if (s && s.length >= 32) return s
  if (process.env.NODE_ENV === 'production') throw new Error('Defina SESSION_SECRET com ao menos 32 caracteres (openssl rand -base64 32).')
  return 'apenas-desenvolvimento-local-0123456789abcdef'
}
