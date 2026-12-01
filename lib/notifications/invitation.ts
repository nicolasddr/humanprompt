import { eq } from 'drizzle-orm'
import { type DbExecutor, projects, profiles, notifications } from '@/lib/db'

export type InvitationNotice = {
  id: string
  userId: string
  projectId: string
  invitedBy: string | null
}

export async function emitInvitationNotification(
  db: DbExecutor,
  inv: InvitationNotice,
): Promise<void> {
  const [proj] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(eq(projects.id, inv.projectId))
    .limit(1)

  let inviterName: string | null = null
  if (inv.invitedBy) {
    const [row] = await db
      .select({ name: profiles.name })
      .from(profiles)
      .where(eq(profiles.id, inv.invitedBy))
      .limit(1)
    inviterName = row?.name ?? null
  }

  await db.insert(notifications).values({
    userId: inv.userId,
    type: 'project_invitation',
    payload: {
      invitation_id: inv.id,
      project_id: inv.projectId,
      project_name: proj?.name ?? null,
      invited_by: inv.invitedBy,
      inviter_name: inviterName,
    },
  })
}
