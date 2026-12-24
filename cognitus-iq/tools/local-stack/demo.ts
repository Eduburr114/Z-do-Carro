/**
 * SOMENTE DESENVOLVIMENTO LOCAL. Recria o banco local e cria contas FICTÍCIAS, uma por papel.
 */
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { resetDatabase } from './db'

export const DEMO_PASSWORD = 'demonstracao-local'
export const DEMO_USERS = { pessoa: null, pesquisa: 'researcher', admin: 'admin', admin2: 'admin' } as const

export async function loadDemo(database: string): Promise<void> {
  const client = new pg.Client({ connectionString: await resetDatabase(database) })
  await client.connect()
  try {
    for (const [name, role] of Object.entries(DEMO_USERS)) {
      const { rows } = await client.query<{ id: string }>(`insert into auth.users (email, encrypted_password) values ($1, extensions.crypt($2, extensions.gen_salt('bf'))) returning id`, [`${name}@demo.invalid`, DEMO_PASSWORD])
      if (role) await client.query('insert into public.staff_roles (user_id, role) values ($1, $2)', [rows[0].id, role])
    }
  } finally {
    await client.end()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  loadDemo(process.env.LOCAL_DB_NAME ?? 'cognitus_local')
    .then(() => console.log(`Banco local pronto. Contas: ${Object.keys(DEMO_USERS).map((n) => `${n}@demo.invalid`).join(', ')}. Senha: ${DEMO_PASSWORD}`))
    .catch((e: Error) => { console.error(e.message); process.exit(1) })
}
