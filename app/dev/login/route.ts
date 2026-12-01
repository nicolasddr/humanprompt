import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ownerDb } from '@/lib/db'
import { provisionUserOnFirstLogin } from '@/lib/auth/provision'
import { checkDevLogin, ensureTestUser } from '@/lib/dev/session'

export async function GET(request: Request) {
  const check = checkDevLogin()
  if (!check.ok) {
    console.warn(`[dev/login] bloqueado: ${check.reason}`)
    return new NextResponse('Not Found', { status: 404 })
  }
  const { config } = check

  const { searchParams, origin } = new URL(request.url)
  const rawNext = searchParams.get('next') ?? '/dashboard'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard'

  await ensureTestUser(config, config.devEmail)

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: config.devEmail,
    password: config.password,
  })
  if (error || !data.user) {
    console.error('[dev/login] login falhou:', error?.message)
    return new NextResponse(`Login de desenvolvimento falhou: ${error?.message}`, { status: 500 })
  }

  const u = data.user
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>
  const name =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    u.email ||
    u.id
  await ownerDb.transaction((tx) =>
    provisionUserOnFirstLogin({ id: u.id, email: u.email ?? '', name }, tx),
  )

  return NextResponse.redirect(`${origin}${next}`)
}
