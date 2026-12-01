import { describe, it, expect, afterEach, vi } from 'vitest'
import { checkDevLogin } from './session'

function stubLocalEnv(over: Record<string, string | undefined> = {}) {
  const env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local',
    SUPABASE_SECRET_KEY: 'sb_secret_local',
    E2E_USER_EMAIL: 'teste@exemplo.com',
    E2E_USER_PASSWORD: 'senha-de-teste',
    ...over,
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('checkDevLogin', () => {
  it('libera com o ambiente local completo', () => {
    stubLocalEnv()
    const check = checkDevLogin()
    expect(check.ok).toBe(true)
  })

  it('aceita localhost além de 127.0.0.1', () => {
    stubLocalEnv({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' })
    expect(checkDevLogin().ok).toBe(true)
  })

  it('recusa quando o Supabase não é local', () => {
    stubLocalEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://abcdef.supabase.co' })
    const check = checkDevLogin()
    expect(check.ok).toBe(false)
    expect(check.ok === false && check.reason).toMatch(/não é local/)
  })

  it('recusa host que apenas contém "localhost"', () => {
    stubLocalEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://localhost.atacante.com' })
    expect(checkDevLogin().ok).toBe(false)
  })

  it('recusa em build de produção, mesmo apontando para o Supabase local', () => {
    stubLocalEnv()
    vi.stubEnv('NODE_ENV', 'production')
    const check = checkDevLogin()
    expect(check.ok).toBe(false)
    expect(check.ok === false && check.reason).toMatch(/production/)
  })

  it('recusa sem as credenciais do usuário de teste', () => {
    stubLocalEnv({ E2E_USER_EMAIL: undefined, E2E_USER_PASSWORD: undefined })
    expect(checkDevLogin().ok).toBe(false)
  })

  it('recusa sem a URL/chave do Supabase', () => {
    stubLocalEnv({ NEXT_PUBLIC_SUPABASE_URL: undefined })
    expect(checkDevLogin().ok).toBe(false)
  })

  it('recusa URL malformada', () => {
    stubLocalEnv({ NEXT_PUBLIC_SUPABASE_URL: 'nao-e-url' })
    expect(checkDevLogin().ok).toBe(false)
  })

  it('usa uma conta separada da do E2E', () => {
    stubLocalEnv()
    const check = checkDevLogin()
    expect(check.ok).toBe(true)
    if (!check.ok) return
    expect(check.config.devEmail).toBe('dev@test.local')
    expect(check.config.devEmail).not.toBe(check.config.email)
  })

  it('permite trocar a conta da rota por DEV_USER_EMAIL', () => {
    stubLocalEnv()
    vi.stubEnv('DEV_USER_EMAIL', 'outro@test.local')
    const check = checkDevLogin()
    expect(check.ok === true && check.config.devEmail).toBe('outro@test.local')
  })

  it('libera sem service_role, deixando secretKey indefinida', () => {
    stubLocalEnv({ SUPABASE_SECRET_KEY: undefined })
    const check = checkDevLogin()
    expect(check.ok).toBe(true)
    expect(check.ok === true && check.config.secretKey).toBeUndefined()
  })
})
