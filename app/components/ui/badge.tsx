import { cx } from './cx'

export type BadgeTone =
  | 'success'
  | 'info'
  | 'neutral'
  | 'warning'
  | 'danger'
  | 'accent'

const tones: Record<BadgeTone, string> = {
  success: 'bg-success-bg text-success-fg',
  info: 'bg-info-bg text-info-fg',
  neutral: 'bg-neutral-bg text-neutral-fg',
  warning: 'bg-warning-bg text-warning-fg',
  danger: 'bg-danger-bg text-danger-fg',
  accent: 'bg-accent-bg text-accent-fg',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cx(
        'rounded-full px-[9px] py-[3px] text-[11px] font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const statusTone: Record<string, BadgeTone> = {
  active: 'success',
  completed: 'info',
  archived: 'neutral',
  pending_onboarding: 'warning',
  inactive: 'neutral',
}

export function StatusBadge({
  status,
  children,
}: {
  status: string
  children: React.ReactNode
}) {
  return <Badge tone={statusTone[status] ?? 'neutral'}>{children}</Badge>
}
