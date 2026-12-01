import { notFound, redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { requireUserId } from '@/lib/supabase/server'
import { transaction, projects, projectMembers, onboardingQuestions } from '@/lib/db'
import { CONSENT_TEXT } from '@/app/onboarding/consent'
import { coerceOptions, type OnboardingQuestion } from '@/app/onboarding/questions'
import { PageShell, PageTitle, PageSubtitle } from '@/app/components/ui/shell'
import { AppTopBar } from '@/app/components/app-top-bar'
import { ConsentForm } from './consent-form'

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const userId = await requireUserId()

  const { project, membership, questions } = await transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, id))
      .limit(1)

    const [membership] = await tx
      .select({ status: projectMembers.status })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, id),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, 'evaluator'),
        ),
      )
      .limit(1)

    const questionRows = await tx
      .select({
        id: onboardingQuestions.id,
        questionText: onboardingQuestions.questionText,
        questionType: onboardingQuestions.questionType,
        options: onboardingQuestions.options,
      })
      .from(onboardingQuestions)
      .where(eq(onboardingQuestions.projectId, id))
      .orderBy(onboardingQuestions.orderIndex)

    const questions = questionRows.map<OnboardingQuestion>((q) => ({
      id: q.id,
      questionText: q.questionText,
      questionType: q.questionType === 'multiple_choice' ? 'multiple_choice' : 'open',
      options: coerceOptions(q.options),
    }))

    return { project, membership, questions }
  })

  if (!project) notFound()
  if (!membership || membership.status !== 'pending_onboarding') {
    redirect(`/projects/${id}`)
  }

  return (
    <PageShell
      header={
        <AppTopBar
          trail={[
            { label: 'Meus projetos', href: '/dashboard' },
            { label: project.name, href: `/projects/${id}` },
            { label: 'Onboarding' },
          ]}
        />
      }
    >
      <PageTitle>Onboarding — {project.name}</PageTitle>
      <PageSubtitle>
        Antes de participar como avaliador, leia e aceite o termo de consentimento
        {questions.length > 0 ? ' e responda às perguntas abaixo' : ''}.
      </PageSubtitle>
      <ConsentForm projectId={id} consentText={CONSENT_TEXT} questions={questions} />
    </PageShell>
  )
}
