import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { checkDevLogin, ensureTestUser } from '../lib/dev/session'
import { ownerDb } from '../lib/db'
import { provisionUserOnFirstLogin } from '../lib/auth/provision'

const STORAGE_PATH = path.join(__dirname, '.auth', 'user.json')

async function globalSetup() {
  const check = checkDevLogin()
  if (!check.ok) {
    throw new Error(`Ambiente de teste inválido: ${check.reason}. Ver .env.test.local.`)
  }
  const { url, publishableKey, secretKey, email, password } = check.config
  if (!secretKey) {
    throw new Error('SUPABASE_SECRET_KEY (service_role local) é obrigatória no E2E. Ver .env.test.local.')
  }
  await ensureTestUser(check.config)

  const anon = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: signIn, error: signInErr } = await anon.auth.signInWithPassword({
    email,
    password,
  })
  if (signInErr || !signIn.session) {
    throw signInErr ?? new Error('Login de teste não retornou sessão')
  }
  const { access_token, refresh_token } = signIn.session

  const fullName =
    (signIn.user?.user_metadata?.full_name as string | undefined) ?? email
  await ownerDb.transaction((tx) =>
    provisionUserOnFirstLogin({ id: signIn.user!.id, email, name: fullName }, tx),
  )

  const cookies: { name: string; value: string }[] = []
  const ssr = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [],
      setAll: (toSet) => {
        for (const { name, value } of toSet) cookies.push({ name, value })
      },
    },
  })
  await ssr.auth.setSession({ access_token, refresh_token })
  if (cookies.length === 0) {
    throw new Error('setSession() não escreveu nenhum cookie de auth')
  }

  const storageState = {
    cookies: cookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: '127.0.0.1',
      path: '/',
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: 'Lax' as const,
    })),
    origins: [],
  }
  mkdirSync(path.dirname(STORAGE_PATH), { recursive: true })
  writeFileSync(STORAGE_PATH, JSON.stringify(storageState, null, 2))
  console.log(`[global-setup] sessão de ${email} salva em ${STORAGE_PATH} (${cookies.length} cookie(s))`)
}

export default globalSetup
