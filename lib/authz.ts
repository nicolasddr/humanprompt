import { and, desc, eq, ne, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import {
  ownerDb,
  type DbExecutor,
  profiles,
  projects,
  projectMembers,
  projectInvitations,
  evaluations,
} from '@/lib/db'

async function any(rows: Promise<unknown[]>): Promise<boolean> {
  return (await rows).length > 0
}

const ONE = sql<number>`1`

export function isMemberOf(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return any(
    db
      .select({ one: ONE })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.status, 'active'),
        ),
      )
      .limit(1),
  )
}

export function isProjectMember(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return any(
    db
      .select({ one: ONE })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1),
  )
}

export function isProjectAdmin(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return any(
    db
      .select({ one: ONE })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, 'administrator'),
          eq(projectMembers.status, 'active'),
        ),
      )
      .limit(1),
  )
}

export async function evaluatorMembershipId(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<string | null> {
  const [row] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.userId, userId),
        eq(projectMembers.role, 'evaluator'),
        eq(projectMembers.status, 'active'),
      ),
    )
    .limit(1)
  return row?.id ?? null
}

export async function isProjectEvaluator(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return (await evaluatorMembershipId(userId, projectId, db)) !== null
}

export async function countSubmittedEvaluations(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(evaluations)
    .innerJoin(projectMembers, eq(projectMembers.id, evaluations.projectMemberId))
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.userId, userId),
        eq(projectMembers.role, 'evaluator'),
      ),
    )
  return row?.total ?? 0
}

export function hasPendingInvitation(
  userId: string,
  projectId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return any(
    db
      .select({ one: ONE })
      .from(projectInvitations)
      .where(
        and(
          eq(projectInvitations.projectId, projectId),
          eq(projectInvitations.inviteeId, userId),
          eq(projectInvitations.status, 'pending'),
        ),
      )
      .limit(1),
  )
}

export function sharesProjectWith(
  userId: string,
  otherUserId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  const me = alias(projectMembers, 'me')
  const them = alias(projectMembers, 'them')
  return any(
    db
      .select({ one: ONE })
      .from(me)
      .innerJoin(them, eq(them.projectId, me.projectId))
      .where(
        and(eq(me.userId, userId), eq(me.status, 'active'), eq(them.userId, otherUserId)),
      )
      .limit(1),
  )
}

export async function canViewResponse(
  userId: string,
  memberId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  const [member] = await db
    .select({ userId: projectMembers.userId, projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(eq(projectMembers.id, memberId))
    .limit(1)
  if (!member) return false
  if (member.userId === userId) return true
  return isProjectAdmin(userId, member.projectId, db)
}

export function canAnswerOnboarding(
  userId: string,
  memberId: string,
  db: DbExecutor = ownerDb,
): Promise<boolean> {
  return any(
    db
      .select({ one: ONE })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.id, memberId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.status, 'pending_onboarding'),
        ),
      )
      .limit(1),
  )
}

export type ProjectMemberRow = {
  memberId: string
  userId: string
  role: string
  status: string
  name: string
  email: string
}

export function listProjectMembers(
  userId: string,
  projectId: string,
  viewer: { isAdmin: boolean; isActive: boolean },
  db: DbExecutor = ownerDb,
): Promise<ProjectMemberRow[]> {
  const scope = viewer.isAdmin
    ? undefined
    : viewer.isActive
      ? or(eq(projectMembers.userId, userId), ne(projectMembers.status, 'pending_onboarding'))
      : eq(projectMembers.userId, userId)
  return db
    .select({
      memberId: projectMembers.id,
      userId: projectMembers.userId,
      role: projectMembers.role,
      status: projectMembers.status,
      name: profiles.name,
      email: profiles.email,
    })
    .from(projectMembers)
    .innerJoin(profiles, eq(profiles.id, projectMembers.userId))
    .where(and(eq(projectMembers.projectId, projectId), scope))
}

export async function findInviteeByEmail(
  callerId: string,
  projectId: string,
  email: string,
  db: DbExecutor = ownerDb,
): Promise<{ id: string; name: string } | null> {
  if (!(await isProjectAdmin(callerId, projectId, db))) return null
  const [row] = await db
    .select({ id: profiles.id, name: profiles.name })
    .from(profiles)
    .where(eq(sql`lower(${profiles.email})`, email.toLowerCase()))
    .limit(1)
  return row ?? null
}

export type PendingInvitation = {
  invitationId: string
  projectId: string
  projectName: string
  inviterName: string | null
  createdAt: string
}

export function listMyPendingInvitations(
  userId: string,
  db: DbExecutor = ownerDb,
): Promise<PendingInvitation[]> {
  const inviter = alias(profiles, 'inviter')
  return db
    .select({
      invitationId: projectInvitations.id,
      projectId: projectInvitations.projectId,
      projectName: projects.name,
      inviterName: inviter.name,
      createdAt: projectInvitations.createdAt,
    })
    .from(projectInvitations)
    .innerJoin(projects, eq(projects.id, projectInvitations.projectId))
    .leftJoin(inviter, eq(inviter.id, projectInvitations.invitedBy))
    .where(
      and(eq(projectInvitations.inviteeId, userId), eq(projectInvitations.status, 'pending')),
    )
    .orderBy(desc(projectInvitations.createdAt))
}
