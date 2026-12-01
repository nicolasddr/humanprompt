export const OTHER_VALUE = '__other__'

export type OnboardingQuestionType = 'open' | 'multiple_choice'

export type OnboardingQuestion = {
  id: string
  questionText: string
  questionType: OnboardingQuestionType
  options: string[] | null
}

export function coerceOptions(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  const opts = raw.filter((o): o is string => typeof o === 'string')
  return opts.length > 0 ? opts : null
}

export function parseOptionsInput(raw: string): string[] {
  return raw
    .split('\n')
    .map((o) => o.trim())
    .filter(Boolean)
}
