export const TASK_TYPE_OPTIONS = [
  { value: 'classification', label: 'Classificação' },
  { value: 'quality_evaluation', label: 'Avaliação de qualidade' },
  { value: 'generation', label: 'Geração' },
  { value: 'mixed', label: 'Não sei / Misto' },
  { value: 'other', label: 'Outro' },
] as const

export type TaskType = (typeof TASK_TYPE_OPTIONS)[number]['value']

const VALUES = TASK_TYPE_OPTIONS.map((o) => o.value) as readonly string[]

export function normalizeTaskType(raw: string | null | undefined): TaskType | null {
  return raw && VALUES.includes(raw) ? (raw as TaskType) : null
}

export function taskTypeLabel(value: string | null | undefined): string | null {
  return TASK_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? null
}
