import { and, eq, isNull, sql } from 'drizzle-orm'
import { ownerDb, type DbExecutor, profiles, projectInvitations } from '@/lib/db'
import { emitInvitationNotification } from '@/lib/notifications/invitation'

export type NewUser = {
  id: string
  email: string
  name: string
}

export async function provisionUserOnFirstLogin(
  user: NewUser,
  db: DbExecutor = ownerDb,
): Promise<void> {
  await db
    .insert(profiles)
    .values({ id: user.id, name: user.name, email: user.email })
    .onConflictDoUpdate({ target: profiles.id, set: { email: user.email } })

  const resolved = await db
    .update(projectInvitations)
    .set({ inviteeId: user.id })
    .where(
      and(
        isNull(projectInvitations.inviteeId),
        eq(projectInvitations.status, 'pending'),
        sql`lower(${projectInvitations.inviteeEmail}) = lower(${user.email})`,
      ),
    )
    .returning({
      id: projectInvitations.id,
      projectId: projectInvitations.projectId,
      invitedBy: projectInvitations.invitedBy,
    })

  if (resolved.length === 0) return

  for (const inv of resolved) {
    await emitInvitationNotification(db, {
      id: inv.id,
      userId: user.id,
      projectId: inv.projectId,
      invitedBy: inv.invitedBy,
    })
  }
}
