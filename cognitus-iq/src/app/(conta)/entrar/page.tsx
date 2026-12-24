import type { Metadata } from 'next'
import Link from 'next/link'
import { ActionForm, Field } from '@/components/form'
import { signIn } from '../actions'

export const metadata: Metadata = { title: 'Entrar' }

export default async function Page({ searchParams }: { searchParams: Promise<{ voltar?: string; erro?: string }> }) {
  const { voltar, erro } = await searchParams
  return (
    <>
      <h1 className="text-3xl">Entrar</h1>
      {erro && <p role="alert" className="mt-3 text-bad">O link expirou ou já foi usado.</p>}
      <ActionForm action={signIn} submit="Entrar" className="mt-4">
        <input type="hidden" name="voltar" value={voltar ?? ''} />
        <Field label="E-mail" name="email" type="email" autoComplete="email" required />
        <Field label="Senha" name="password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <p className="mt-6"><Link className="text-accent underline" href="/recuperar">Esqueci minha senha</Link></p>
      <p className="mt-2"><Link className="text-accent underline" href="/criar-conta">Criar conta</Link></p>
    </>
  )
}
