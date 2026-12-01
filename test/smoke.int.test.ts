import { describe, it, expect, afterAll } from 'vitest'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 })

afterAll(async () => {
  await sql.end()
})

describe('smoke: banco local', () => {
  it('conecta e responde a um SELECT trivial', async () => {
    const [row] = await sql<{ ok: number }[]>`select 1 as ok`
    expect(row.ok).toBe(1)
  })
})
