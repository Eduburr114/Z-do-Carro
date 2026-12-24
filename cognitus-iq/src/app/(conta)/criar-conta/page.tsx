import type { Metadata } from 'next'
import Link from 'next/link'
import { ActionForm, Field } from '@/components/form'
import { signUp } from '../actions'

export const metadata: Metadata = { title: 'Criar conta' }

export default function Page() {
  return (
    <>
      <h1 className="text-3xl">Criar conta</h1>
      <p className="mt-3 text-muted">A conta guarda seus resultados e permite continuar uma avaliação depois. Só pedimos o e-mail.</p>
      <ActionForm action={signUp} submit="Criar conta" className="mt-2">
        <Field label="E-mail" name="email" type="email" autoComplete="email" required />
        <Field label="Senha" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} hint="Ao menos 10 caracteres." required />
      </ActionForm>
      <p className="mt-6 text-muted">Veja como tratamos seus dados em <Link className="text-accent underline" href="/privacidade">Privacidade</Link>.</p>
      <p className="mt-2"><Link className="text-accent underline" href="/entrar">Já tenho conta</Link></p>
    </>
  )
}
