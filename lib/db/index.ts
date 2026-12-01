import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'
import * as relations from './relations'

const globalForDb = globalThis as unknown as { __dbClient?: ReturnType<typeof postgres> }
const client = globalForDb.__dbClient ?? postgres(process.env.DATABASE_URL!, { prepare: false })
if (process.env.NODE_ENV !== 'production') globalForDb.__dbClient = client

const baseDb = drizzle(client, { schema: { ...schema, ...relations } })

export type Transaction = Parameters<Parameters<typeof baseDb.transaction>[0]>[0]

export type DbExecutor = typeof baseDb | Transaction

export const ownerDb = baseDb

export async function transaction<T>(
  run: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return baseDb.transaction(run)
}

export function pgErrorCode(err: unknown): string | undefined {
  for (const candidate of [err, (err as { cause?: unknown } | null)?.cause]) {
    const code = (candidate as { code?: unknown } | null)?.code
    if (typeof code === 'string') return code
  }
  return undefined
}

export * from './schema'
