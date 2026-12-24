import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Antes de cada página: define a Content-Security-Policy com nonce e renova a sessão.
 * Não é barreira de autorização: páginas, ações e o próprio banco conferem de novo.
 */
function policy(nonce: string) {
  const dev = process.env.NODE_ENV !== 'production'
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? ` 'unsafe-eval'` : ''}`, // WebAssembly: diagramação do PDF
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self' data:`,
    `connect-src 'self' data: blob:${dev ? ' ws:' : ''}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = policy(nonce)
  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', csp)
  let response = NextResponse.next({ request: { headers } })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (url && key) {
    const options = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: url.startsWith('https://') }
    const supabase = createServerClient(url, key, {
      cookieOptions: options,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const c of list) request.cookies.set(c.name, c.value)
          headers.set('cookie', request.cookies.toString())
          response = NextResponse.next({ request: { headers } })
          for (const c of list) response.cookies.set(c.name, c.value, { ...c.options, ...options })
        },
      },
    })
    await supabase.auth.getClaims()
  }
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = { matcher: ['/((?!_next/static|_next/image|icon.svg|favicon.ico).*)'] }
