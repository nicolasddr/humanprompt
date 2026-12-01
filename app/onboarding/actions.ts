'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, desc, eq } from 'drizzle-orm'
import { requireUserId } from '@/lib/supabase/server'
import {
  transaction,
  projectMembers,
  projectInvitations,
  onboardingQuestions,
  onboardingResponses,
} from '@/lib/db'
import { hasPendingInvitation } from '@/lib/authz'
import { CONSENT_TEXT } from './consent'
import { OTHER_VALUE, coerceOptions } from './questions'
import { ANSWER_MAX } from '@/lib/limits'

export type OnboardingState = { error: string } | null

export async function acceptInvitation(formData: FormData): Promise<void> {
  const userId = await requireUserId()

  const projectId = String(formData.get('project_id') ?? '')
  if (!projectId) redirect('/dashboard')

  const joined = await transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: projectMembers.id, status: projectMembers.status })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, 'evaluator'),
        ),
      )
      .limit(1)
    if (existing && existing.status !== 'inactive') return true

    if (!(await hasPendingInvitation(userId, projectId, tx))) return false

    if (existing) {
      await tx
        .update(projectMembers)
        .set({ status: 'pending_onboarding' })
        .where(and(eq(projectMembers.id, existing.id), eq(projectMembers.status, 'inactive')))
    } else {
      await tx.insert(projectMembers).values({
        projectId,
        userId: userId,
        role: 'evaluator',
        status: 'pending_onboarding',
      })
    }

    await tx
      .update(projectInvitations)
      .set({ status: 'accepted', resolvedAt: new Date().toISOString() })
      .where(
        and(
          eq(projectInvitations.projectId, projectId),
          eq(projectInvitations.inviteeId, userId),
          eq(projectInvitations.status, 'pending'),
        ),
      )
    return true
  })

  redirect(joined ? `/projects/${projectId}/onboarding` : `/projects/${projectId}`)
}

export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const userId = await requireUserId()

  const projectId = String(formData.get('project_id') ?? '')
  const consented = formData.get('consent') === 'on'
  if (!projectId) return { error: 'Projeto inválido.' }
  if (!consented) {
    return { error: 'É necessário aceitar o termo de consentimento para concluir o onboarding.' }
  }

  const now = new Date().toISOString()

  const result = await transaction(async (tx) => {
    const [member] = await tx
      .select({ id: projectMembers.id, status: projectMembers.status })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, 'evaluator'),
        ),
      )
      .limit(1)

    if (!member || member.status !== 'pending_onboarding') return { done: true } as const

    const questions = await tx
      .select({
        id: onboardingQuestions.id,
        questionType: onboardingQuestions.questionType,
        options: onboardingQuestions.options,
      })
      .from(onboardingQuestions)
      .where(eq(onboardingQuestions.projectId, projectId))
      .orderBy(onboardingQuestions.orderIndex)

    const answers: { projectMemberId: string; questionId: string; answer: string }[] = []
    for (const q of questions) {
      const raw = String(formData.get(`q_${q.id}`) ?? '').trim()
      let answer = raw
      if (q.questionType === 'multiple_choice') {
        const options = coerceOptions(q.options) ?? []
        if (raw === OTHER_VALUE) {
          answer = String(formData.get(`q_${q.id}__other`) ?? '').trim()
        } else if (!options.includes(raw)) {
          answer = ''
        }
      }
      if (!answer) return { invalid: true } as const
      if (answer.length > ANSWER_MAX) return { invalid: true, tooLong: true } as const
      answers.push({ projectMemberId: member.id, questionId: q.id, answer })
    }

    await tx
      .delete(onboardingResponses)
      .where(eq(onboardingResponses.projectMemberId, member.id))
    if (answers.length > 0) {
      await tx.insert(onboardingResponses).values(answers)
    }
    await tx
      .update(projectMembers)
      .set({
        status: 'active',
        consentAcceptedAt: now,
        consentTextSnapshot: CONSENT_TEXT,
        onboardingCompletedAt: now,
      })
      .where(
        and(
          eq(projectMembers.id, member.id),
          eq(projectMembers.status, 'pending_onboarding'),
        ),
      )
    return { ok: true } as const
  })

  if ('invalid' in result) {
    return 'tooLong' in result
      ? { error: `Uma das respostas passa do limite de ${ANSWER_MAX} caracteres.` }
      : { error: 'Responda todas as perguntas do onboarding para concluir.' }
  }

  if ('ok' in result) revalidatePath('/dashboard')
  redirect(`/projects/${projectId}`)
}

export async function abandonOnboarding(formData: FormData): Promise<void> {
  const userId = await requireUserId()

  const projectId = String(formData.get('project_id') ?? '')
  if (!projectId) redirect('/dashboard')

  await transaction(async (tx) => {
    const [member] = await tx
      .select({ id: projectMembers.id, consentAcceptedAt: projectMembers.consentAcceptedAt })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, 'evaluator'),
          eq(projectMembers.status, 'pending_onboarding'),
        ),
      )
      .limit(1)
    if (!member) return

    if (member.consentAcceptedAt) {
      await tx
        .update(projectMembers)
        .set({ status: 'inactive' })
        .where(eq(projectMembers.id, member.id))
    } else {
      await tx.delete(projectMembers).where(eq(projectMembers.id, member.id))
    }

    const [accepted] = await tx
      .select({ id: projectInvitations.id })
      .from(projectInvitations)
      .where(
        and(
          eq(projectInvitations.projectId, projectId),
          eq(projectInvitations.inviteeId, userId),
          eq(projectInvitations.status, 'accepted'),
        ),
      )
      .orderBy(desc(projectInvitations.resolvedAt))
      .limit(1)
    if (!accepted) return

    await tx
      .update(projectInvitations)
      .set({ status: 'pending', resolvedAt: null })
      .where(eq(projectInvitations.id, accepted.id))
  })

  revalidatePath('/dashboard')
  redirect('/dashboard')
}
