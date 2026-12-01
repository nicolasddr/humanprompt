import { createClient } from '@supabase/supabase-js'

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

const DEFAULT_DEV_USER_EMAIL = 'dev@test.local'

export type DevLoginConfig = {
  url: string
  publishableKey: string
  secretKey: string | undefined
  email: string
  devEmail: string
  password: string
}

export type DevLoginCheck =
  | { ok: true; config: DevLoginConfig }
  | { ok: false; reason: string }

export function checkDevLogin(): DevLoginCheck {
  if (process.env.NODE_ENV === 'production') {
    return { ok: false, reason: 'NODE_ENV=production' }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) {
    return { ok: false, reason: 'NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY ausentes' }
  }

  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    return { ok: false, reason: `NEXT_PUBLIC_SUPABASE_URL inválida: ${url}` }
  }
  if (!LOCAL_HOSTS.has(host)) {
    return { ok: false, reason: `Supabase não é local (host: ${host})` }
  }

  const email = process.env.E2E_USER_EMAIL
  const password = process.env.E2E_USER_PASSWORD
  if (!email || !password) {
    return { ok: false, reason: 'E2E_USER_EMAIL/E2E_USER_PASSWORD ausentes' }
  }

  return {
    ok: true,
    config: {
      url,
      publishableKey,
      secretKey: process.env.SUPABASE_SECRET_KEY,
      email,
      devEmail: process.env.DEV_USER_EMAIL || DEFAULT_DEV_USER_EMAIL,
      password,
    },
  }
}

export async function ensureTestUser(
  config: DevLoginConfig,
  email: string = config.email,
): Promise<void> {
  if (!config.secretKey) return

  const admin = createClient(config.url, config.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { error } = await admin.auth.admin.createUser({
    email,
    password: config.password,
    email_confirm: true,
  })
  if (error && !/already|registered|exists/i.test(error.message)) throw error
}
