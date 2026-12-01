'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { requireUserId } from '@/lib/supabase/server'
import { transaction, projectInvitations } from '@/lib/db'

export async function declineInvitation(formData: FormData): Promise<void> {
  const userId = await requireUserId()

  const invitationId = String(formData.get('invitation_id') ?? '')
  if (!invitationId) return

  await transaction((tx) =>
    tx
      .update(projectInvitations)
      .set({ status: 'declined', resolvedAt: new Date().toISOString() })
      .where(
        and(
          eq(projectInvitations.id, invitationId),
          eq(projectInvitations.inviteeId, userId),
          eq(projectInvitations.status, 'pending'),
        ),
      ),
  )

  revalidatePath('/dashboard')
}
