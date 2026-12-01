'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, isNull } from 'drizzle-orm'
import { requireUserId } from '@/lib/supabase/server'
import { transaction, notifications } from '@/lib/db'

export async function markNotificationRead(formData: FormData): Promise<void> {
  const userId = await requireUserId()

  const id = String(formData.get('notification_id') ?? '')
  if (!id) return

  await transaction((tx) =>
    tx
      .update(notifications)
      .set({ readAt: new Date().toISOString() })
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
        ),
      ),
  )

  revalidatePath('/dashboard')
}

export async function markAllNotificationsRead(): Promise<void> {
  const userId = await requireUserId()

  await transaction((tx) =>
    tx
      .update(notifications)
      .set({ readAt: new Date().toISOString() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  )

  revalidatePath('/dashboard')
}
