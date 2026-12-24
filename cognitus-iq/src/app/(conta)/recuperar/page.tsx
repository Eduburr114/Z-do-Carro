import type { Metadata } from 'next'
import { ActionForm, Field } from '@/components/form'
import { recover } from '../actions'

export const metadata: Metadata = { title: 'Recuperar senha' }

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams
  return (
    <>
      <h1 className="text-3xl">Recuperar senha</h1>
      {erro && <p role="alert" className="mt-3 text-bad">O link expirou ou já foi usado. Peça outro.</p>}
      <ActionForm action={recover} submit="Enviar link"><Field label="E-mail" name="email" type="email" autoComplete="email" required /></ActionForm>
    </>
  )
}
