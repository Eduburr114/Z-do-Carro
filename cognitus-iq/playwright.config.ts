import { defineConfig, devices } from '@playwright/test'

/** Dois servidores: 3210 com contas (emulador local) e 3211 só com a demonstração. Rode `pnpm build` antes. */
const local = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54421',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_somente_desenvolvimento',
  SUPABASE_SECRET_KEY: 'sb_secret_local_somente_desenvolvimento',
  SESSION_SECRET: 'segredo-local-somente-desenvolvimento-0123456789',
}
const none = { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', SESSION_SECRET: local.SESSION_SECRET }

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 150_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { locale: 'pt-BR', trace: 'off' },
  projects: [
    { name: 'demo', testMatch: /demo|paginas/, use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:3211' } },
    { name: 'celular', testMatch: /demo/, use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:3211' } },
    { name: 'contas', testMatch: /contas/, use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:3210' } },
  ],
  webServer: [
    { command: 'pnpm -s local:db && pnpm -s local:api', url: 'http://127.0.0.1:54421/health', ignoreHTTPSErrors: true, reuseExistingServer: false },
    { command: 'npx next start -p 3210 -H 127.0.0.1', port: 3210, env: local },
    { command: 'npx next start -p 3211 -H 127.0.0.1', port: 3211, env: none },
  ],
})
