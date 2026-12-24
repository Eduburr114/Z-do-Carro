import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ActionForm, Field } from '@/components/form'
import { currentUser } from '@/lib/supabase/server'
import { newPassword } from '../actions'

export const metadata: Metadata = { title: 'Nova senha' }

export default async function Page() {
  if (!(await currentUser())) redirect('/recuperar?erro=link')
  return (
    <>
      <h1 className="text-3xl">Nova senha</h1>
      <ActionForm action={newPassword} submit="Salvar senha"><Field label="Nova senha" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} hint="Ao menos 10 caracteres. As outras sessões serão encerradas." required /></ActionForm>
    </>
  )
}
