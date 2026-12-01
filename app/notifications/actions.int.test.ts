import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { eq } from 'drizzle-orm'

const auth = vi.hoisted(() => ({ userId: null as string | null }))

vi.mock('@/lib/supabase/server', async () => {
  const { supabaseServerMock } = await import('@/test/helpers')
  return supabaseServerMock(auth)
})
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  },
}))

import { markNotificationRead, markAllNotificationsRead } from '@/app/notifications/actions'
import { ownerDb, notifications } from '@/lib/db'
import { createUser, addNotification, cleanup } from '@/test/helpers'

function fd(fields: Record<string, string>): FormData {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  return form
}

describe('app/notifications/actions — escopo "own" explícito', () => {
  let users: string[]

  async function newUser(name?: string): Promise<string> {
    const id = await createUser(ownerDb, name)
    users.push(id)
    return id
  }
  async function readAtOf(id: string): Promise<string | null> {
    const [row] = await ownerDb
      .select({ readAt: notifications.readAt })
      .from(notifications)
      .where(eq(notifications.id, id))
    return row.readAt
  }

  beforeEach(() => {
    users = []
    auth.userId = null
  })
  afterEach(async () => {
    await cleanup([], users)
  })

  it('markNotificationRead: não marca a notificação de outro; marca a própria', async () => {
    const a = await newUser('A')
    const b = await newUser('B')
    const nA = await addNotification(ownerDb, a)
    const nB = await addNotification(ownerDb, b)

    auth.userId = a
    await markNotificationRead(fd({ notification_id: nB }))
    expect(await readAtOf(nB)).toBeNull()

    await markNotificationRead(fd({ notification_id: nA }))
    expect(await readAtOf(nA)).not.toBeNull()
  })

  it('markAllNotificationsRead: só marca as próprias', async () => {
    const a = await newUser('A')
    const b = await newUser('B')
    const nA = await addNotification(ownerDb, a)
    const nB = await addNotification(ownerDb, b)

    auth.userId = a
    await markAllNotificationsRead()
    expect(await readAtOf(nA)).not.toBeNull()
    expect(await readAtOf(nB)).toBeNull()
  })
})
