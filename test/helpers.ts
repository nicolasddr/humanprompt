import { and, eq, inArray, sql } from 'drizzle-orm'
import {
  ownerDb,
  type DbExecutor,
  type Transaction,
  projects,
  profiles,
  projectMembers,
  projectInvitations,
  onboardingQuestions,
  onboardingResponses,
  notifications,
  superAdmins,
  codebookVersions,
  codebookDefinitions,
  codebookCriteria,
  promptVersions,
  inputItems,
  rounds,
  responses,
  evaluations,
  scores,
  roundOutliers,
  consensusNotes,
} from '@/lib/db'

const ROLLBACK = Symbol('rollback')

export type AuthState = { userId: string | null }

export function supabaseServerMock(auth: AuthState) {
  return {
    getClaims: async () => (auth.userId ? { sub: auth.userId } : null),
    requireUserId: async (): Promise<string> => {
      const { userId } = auth
      if (userId) return userId
      const { redirect } = await import('next/navigation')
      redirect('/login')
      throw new Error('requireUserId: redirect() não interrompeu o fluxo')
    },
  }
}

export async function inRollbackTx(run: (tx: Transaction) => Promise<void>): Promise<void> {
  try {
    await ownerDb.transaction(async (tx) => {
      await run(tx)
      throw ROLLBACK
    })
  } catch (e) {
    if (e !== ROLLBACK) throw e
  }
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}@test.local`
}

export async function createUser(
  tx: DbExecutor,
  name = 'Usuário de Teste',
  email = uniqueEmail('user'),
): Promise<string> {
  const rows = await tx.execute<{ id: string }>(
    sql`select tests.create_user(${email}, ${name}) as id`,
  )
  return rows[0].id
}

export async function createProject(
  tx: DbExecutor,
  createdBy: string,
  name = 'Projeto de Teste',
  opts: { phase?: number } = {},
): Promise<string> {
  const [row] = await tx
    .insert(projects)
    .values({ name, createdBy, ...(opts.phase === undefined ? {} : { phase: opts.phase }) })
    .returning({ id: projects.id })
  await tx
    .insert(projectMembers)
    .values({ projectId: row.id, userId: createdBy, role: 'administrator', status: 'active' })
  return row.id
}

export async function addActiveEvaluator(
  tx: DbExecutor,
  projectId: string,
  userId: string,
): Promise<string> {
  const now = new Date().toISOString()
  const [row] = await tx
    .insert(projectMembers)
    .values({
      projectId,
      userId,
      role: 'evaluator',
      status: 'active',
      consentAcceptedAt: now,
      consentTextSnapshot: 'Consentimento de teste.',
      onboardingCompletedAt: now,
    })
    .returning({ id: projectMembers.id })
  return row.id
}

export async function addActiveAdmin(
  tx: DbExecutor,
  projectId: string,
  userId: string,
): Promise<string> {
  const [row] = await tx
    .insert(projectMembers)
    .values({ projectId, userId, role: 'administrator', status: 'active' })
    .returning({ id: projectMembers.id })
  return row.id
}

export async function addPendingMember(
  tx: DbExecutor,
  projectId: string,
  userId: string,
): Promise<string> {
  const [row] = await tx
    .insert(projectMembers)
    .values({ projectId, userId, role: 'evaluator', status: 'pending_onboarding' })
    .returning({ id: projectMembers.id })
  return row.id
}

export async function setMemberStatus(
  tx: DbExecutor,
  projectId: string,
  userId: string,
  role: 'administrator' | 'evaluator',
  status: 'active' | 'pending_onboarding' | 'inactive',
): Promise<void> {
  await tx
    .update(projectMembers)
    .set({ status })
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.userId, userId),
        eq(projectMembers.role, role),
      ),
    )
}

export async function addPendingInvitation(
  tx: DbExecutor,
  projectId: string,
  inviteeId: string,
  invitedBy: string,
): Promise<string> {
  const [row] = await tx
    .insert(projectInvitations)
    .values({
      projectId,
      inviteeId,
      inviteeEmail: uniqueEmail('invitee'),
      invitedBy,
      status: 'pending',
    })
    .returning({ id: projectInvitations.id })
  return row.id
}

export async function addOnboardingQuestion(
  tx: DbExecutor,
  projectId: string,
  opts: {
    text?: string
    type?: 'open' | 'multiple_choice'
    options?: string[] | null
    orderIndex?: number
  } = {},
): Promise<string> {
  const [row] = await tx
    .insert(onboardingQuestions)
    .values({
      projectId,
      questionText: opts.text ?? 'Pergunta de teste',
      questionType: opts.type ?? 'open',
      options: opts.options ?? null,
      orderIndex: opts.orderIndex ?? 0,
    })
    .returning({ id: onboardingQuestions.id })
  return row.id
}

export type CriterionFixture = {
  name: string
  description?: string | null
  levels?: Partial<Record<'high' | 'medium' | 'low', string>>
}

function levelColumns(criterion: CriterionFixture) {
  return {
    highDescription: criterion.levels?.high ?? null,
    mediumDescription: criterion.levels?.medium ?? null,
    lowDescription: criterion.levels?.low ?? null,
  }
}

export type DefinitionFixture = {
  title: string
  type: string
  description?: string | null
  criteria?: CriterionFixture[]
}

export async function addCodebookVersion(
  tx: DbExecutor,
  projectId: string,
  createdBy: string,
  opts: {
    versionNumber?: number
    note?: string | null
    usedAt?: string | null
    definitions?: DefinitionFixture[]
    generalCriteria?: CriterionFixture[]
    perResponseCriteria?: CriterionFixture[]
  } = {},
): Promise<string> {
  const [row] = await tx
    .insert(codebookVersions)
    .values({
      projectId,
      versionNumber: opts.versionNumber ?? 1,
      note: opts.note ?? null,
      createdBy,
      usedAt: opts.usedAt ?? null,
    })
    .returning({ id: codebookVersions.id })

  const definitions = opts.definitions ?? [{ title: 'Definição de teste', type: 'category' }]
  const inserted: { id: string; orderIndex: number }[] = []
  if (definitions.length > 0) {
    inserted.push(
      ...(await tx
        .insert(codebookDefinitions)
        .values(
          definitions.map((definition, index) => ({
            codebookVersionId: row.id,
            title: definition.title,
            type: definition.type,
            description: definition.description ?? null,
            orderIndex: index,
          })),
        )
        .returning({
          id: codebookDefinitions.id,
          orderIndex: codebookDefinitions.orderIndex,
        })),
    )
  }

  const idByIndex = new Map(inserted.map((d) => [d.orderIndex, d.id]))
  const criteria = [
    ...definitions.flatMap((definition, index) =>
      (definition.criteria ?? []).map((criterion, order) => ({
        codebookVersionId: row.id,
        definitionId: idByIndex.get(index)!,
        scope: 'specific',
        name: criterion.name,
        description: criterion.description ?? null,
        ...levelColumns(criterion),
        orderIndex: order,
      })),
    ),
    ...(opts.generalCriteria ?? []).map((criterion, order) => ({
      codebookVersionId: row.id,
      definitionId: null,
      scope: 'general',
      name: criterion.name,
      description: criterion.description ?? null,
      ...levelColumns(criterion),
      orderIndex: order,
    })),
    ...(opts.perResponseCriteria ?? []).map((criterion, order) => ({
      codebookVersionId: row.id,
      definitionId: null,
      scope: 'per_response',
      name: criterion.name,
      description: criterion.description ?? null,
      ...levelColumns(criterion),
      orderIndex: order,
    })),
  ]
  if (criteria.length > 0) await tx.insert(codebookCriteria).values(criteria)

  return row.id
}

export async function addPromptVersion(
  tx: DbExecutor,
  projectId: string,
  createdBy: string,
  opts: {
    versionNumber?: number
    text?: string
    usedAt?: string | null
    name?: string | null
    description?: string | null
    changeLog?: string | null
  } = {},
): Promise<string> {
  const [row] = await tx
    .insert(promptVersions)
    .values({
      projectId,
      versionNumber: opts.versionNumber ?? 1,
      text: opts.text ?? 'Prompt de teste',
      name: opts.name ?? null,
      description: opts.description ?? null,
      changeLog: opts.changeLog ?? null,
      createdBy,
      usedAt: opts.usedAt ?? null,
    })
    .returning({ id: promptVersions.id })
  return row.id
}

export async function addInputItem(
  tx: DbExecutor,
  projectId: string,
  createdBy: string,
  opts: { name?: string; content?: string; usedAt?: string | null } = {},
): Promise<string> {
  const [row] = await tx
    .insert(inputItems)
    .values({
      projectId,
      name: opts.name ?? 'Item de teste',
      content: opts.content ?? 'Conteúdo de teste',
      createdBy,
      usedAt: opts.usedAt ?? null,
    })
    .returning({ id: inputItems.id })
  return row.id
}

export async function addRound(
  tx: DbExecutor,
  projectId: string,
  createdBy: string,
  codebookVersionId: string,
  promptVersionId: string,
  opts: {
    roundNumber?: number
    status?: 'open' | 'closed'
    closedAt?: string | null
    phase?: number
  } = {},
): Promise<string> {
  const status = opts.status ?? 'open'
  const [row] = await tx
    .insert(rounds)
    .values({
      projectId,
      roundNumber: opts.roundNumber ?? 1,
      status,
      phase: opts.phase ?? 2,
      codebookVersionId,
      promptVersionId,
      createdBy,
      closedAt:
        status === 'closed'
          ? (opts.closedAt ?? new Date().toISOString())
          : null,
    })
    .returning({ id: rounds.id })
  return row.id
}

export async function addResponse(
  tx: DbExecutor,
  roundId: string,
  inputItemId: string,
  createdBy: string,
  opts: {
    text?: string
    source?: 'generated' | 'pasted'
    model?: string
    modelVersion?: string
    promptVersionId?: string
    codebookVersionId?: string
    sentInput?: string | null
  } = {},
): Promise<string> {
  const [round] = await tx
    .select({
      promptVersionId: rounds.promptVersionId,
      codebookVersionId: rounds.codebookVersionId,
    })
    .from(rounds)
    .where(eq(rounds.id, roundId))
    .limit(1)
  const [row] = await tx
    .insert(responses)
    .values({
      roundId,
      inputItemId,
      text: opts.text ?? 'Resposta de teste',
      sentInput: opts.sentInput ?? null,
      source: opts.source ?? 'generated',
      model: opts.model ?? 'modelo-de-teste',
      modelVersion: opts.modelVersion ?? 'modelo-de-teste-2026-01-01',
      promptVersionId: opts.promptVersionId ?? round.promptVersionId,
      codebookVersionId: opts.codebookVersionId ?? round.codebookVersionId,
      createdBy,
    })
    .returning({ id: responses.id })
  return row.id
}

export type CellFixture = {
  definitionId: string | null
  criterionId: string
  value?: 'high' | 'medium' | 'low'
  justification?: string | null
}

export async function addEvaluation(
  tx: DbExecutor,
  roundId: string,
  responseId: string,
  projectMemberId: string,
  opts: { submittedAt?: string; cells?: CellFixture[] } = {},
): Promise<string> {
  const [row] = await tx
    .insert(evaluations)
    .values({
      roundId,
      responseId,
      projectMemberId,
      ...(opts.submittedAt === undefined ? {} : { submittedAt: opts.submittedAt }),
    })
    .returning({ id: evaluations.id })
  const cells = opts.cells ?? []
  if (cells.length > 0) {
    await tx.insert(scores).values(
      cells.map((cell) => ({
        evaluationId: row.id,
        definitionId: cell.definitionId,
        criterionId: cell.criterionId,
        value: cell.value ?? 'high',
        justification: cell.justification ?? null,
      })),
    )
  }
  return row.id
}

export async function addScore(
  tx: DbExecutor,
  evaluationId: string,
  definitionId: string | null,
  criterionId: string,
  opts: { value?: 'high' | 'medium' | 'low'; justification?: string | null } = {},
): Promise<string> {
  const [row] = await tx
    .insert(scores)
    .values({
      evaluationId,
      definitionId,
      criterionId,
      value: opts.value ?? 'high',
      justification: opts.justification ?? null,
    })
    .returning({ id: scores.id })
  return row.id
}

export async function addOutlier(
  tx: DbExecutor,
  roundId: string,
  projectMemberId: string,
  markedBy: string,
  opts: { reason?: string; markedAt?: string; removedBy?: string; removedAt?: string } = {},
): Promise<string> {
  const removedBy = opts.removedBy ?? null
  const [row] = await tx
    .insert(roundOutliers)
    .values({
      roundId,
      projectMemberId,
      reason: opts.reason ?? 'Justificativa de teste',
      markedBy,
      ...(opts.markedAt === undefined ? {} : { markedAt: opts.markedAt }),
      removedBy,
      removedAt: removedBy === null ? null : (opts.removedAt ?? new Date().toISOString()),
    })
    .returning({ id: roundOutliers.id })
  return row.id
}

export async function addConsensusNote(
  tx: DbExecutor,
  opts: {
    roundId: string
    responseId: string
    definitionId: string | null
    criterionId: string
    projectMemberId: string
    visibility: 'shared' | 'private'
    text?: string
  },
): Promise<string> {
  const [row] = await tx
    .insert(consensusNotes)
    .values({
      roundId: opts.roundId,
      responseId: opts.responseId,
      definitionId: opts.definitionId,
      criterionId: opts.criterionId,
      projectMemberId: opts.projectMemberId,
      visibility: opts.visibility,
      text: opts.text ?? 'Anotação de teste',
    })
    .returning({ id: consensusNotes.id })
  return row.id
}

export async function addNotification(
  tx: DbExecutor,
  userId: string,
  type = 'project_invitation',
): Promise<string> {
  const [row] = await tx
    .insert(notifications)
    .values({ userId, type, payload: {} })
    .returning({ id: notifications.id })
  return row.id
}

export async function addOnboardingResponse(
  tx: DbExecutor,
  projectMemberId: string,
  questionId: string,
  answer: string,
): Promise<void> {
  await tx.insert(onboardingResponses).values({ projectMemberId, questionId, answer })
}

export async function memberId(
  tx: DbExecutor,
  projectId: string,
  userId: string,
): Promise<string> {
  const [row] = await tx
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1)
  return row.id
}

export async function cleanup(projectIds: string[], userIds: string[]): Promise<void> {
  if (projectIds.length > 0) {
    const roundIds = ownerDb
      .select({ id: rounds.id })
      .from(rounds)
      .where(inArray(rounds.projectId, projectIds))
    await ownerDb.delete(consensusNotes).where(inArray(consensusNotes.roundId, roundIds))
    await ownerDb.delete(roundOutliers).where(inArray(roundOutliers.roundId, roundIds))
    await ownerDb.delete(evaluations).where(inArray(evaluations.roundId, roundIds))
    await ownerDb.delete(responses).where(inArray(responses.roundId, roundIds))
    await ownerDb.delete(projects).where(inArray(projects.id, projectIds))
  }
  if (userIds.length > 0) {
    await ownerDb.delete(superAdmins).where(inArray(superAdmins.userId, userIds))
    await ownerDb.delete(profiles).where(inArray(profiles.id, userIds))
  }
  for (const id of userIds) {
    await ownerDb.execute(sql`delete from auth.users where id = ${id}`)
  }
}
