import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/source-serif-4'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { THEME_SCRIPT } from '@/components/theme-script'

export const metadata: Metadata = {
  title: { default: 'Cognitus IQ', template: '%s | Cognitus IQ' },
  description: 'Teste adaptativo de oito habilidades cognitivas, em desenvolvimento e ainda não validado. Mostra o resultado e a incerteza dele.',
}
export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f1f5f6' }, { media: '(prefers-color-scheme: dark)', color: '#0f1b23' }] }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  )
}
