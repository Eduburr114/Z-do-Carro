import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="no-print mt-auto border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-2 px-4 py-8 text-muted sm:px-6">
        <p className="mr-auto max-w-xl">O Cognitus IQ está em desenvolvimento e não foi validado. Não substitui avaliação por psicólogo.</p>
        <Link href="/metodologia" className="py-1 underline">Metodologia</Link>
        <Link href="/privacidade" className="py-1 underline">Privacidade</Link>
      </div>
    </footer>
  )
}
