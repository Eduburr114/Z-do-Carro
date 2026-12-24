import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'

export const metadata: Metadata = { title: 'Privacidade' }

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-4xl">Privacidade</h1>
        <div className="prose-doc mt-6">
          <p>Minuta. O texto precisa de revisão jurídica e dos dados do controlador e do encarregado antes de o serviço ser aberto ao público.</p>
          <h2>Sem conta</h2>
          <p>Nada do que você responde é gravado no servidor. O andamento viaja cifrado entre o seu navegador e o servidor e existe só na aba aberta.</p>
          <h2>Com conta</h2>
          <p>Guardamos seu e-mail, sua idade em anos em cada avaliação, suas respostas, os tempos e o resultado. A base legal é o seu consentimento. Usamos esses dados apenas para aplicar o teste e mostrar o resultado a você.</p>
          <h2>Pesquisa, se você aceitar</h2>
          <p>É um consentimento separado e opcional. Os pesquisadores recebem as respostas com um código aleatório, sem nome, e-mail ou data. Como ainda seria possível, em tese, religar o código à conta, tratamos esses dados como pessoais, e não como anônimos.</p>
          <h2>Seus direitos</h2>
          <p>Em <Link href="/meus-dados">Meus dados</Link> você pode baixar tudo o que temos, corrigir as informações, retirar cada consentimento e excluir a conta. A exclusão apaga respostas e resultados de imediato.</p>
          <h2>Cookies e terceiros</h2>
          <p>Usamos só os cookies necessários para manter você conectado. Não há rastreadores nem publicidade. A hospedagem e o banco de dados são serviços contratados, que tratam os dados em nosso nome.</p>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
