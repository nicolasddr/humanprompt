import { cx } from './cx'

export type AlertTone = 'error' | 'success' | 'notice' | 'neutral'

const tones: Record<AlertTone, string> = {
  error: 'bg-danger-bg text-danger-fg border-danger-border',
  success: 'bg-success-bg text-success-fg border-success-border',
  notice: 'bg-warning-bg text-warning-fg border-warning-border',
  neutral: 'bg-surface-subtle border-line text-label',
}

const defaultRole: Record<AlertTone, React.AriaRole | undefined> = {
  error: 'alert',
  success: 'status',
  notice: undefined,
  neutral: undefined,
}

export function Alert({
  tone,
  role,
  className,
  icon,
  children,
}: {
  tone: AlertTone
  role?: React.AriaRole
  className?: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <p
      role={role ?? defaultRole[tone]}
      className={cx(
        'rounded-control border px-3 py-[10px] text-[13px]',
        tones[tone],
        icon ? 'flex items-start gap-2' : null,
        className,
      )}
    >
      {icon ? (
        <>
          <span className="mt-px inline-flex">{icon}</span>
          <span>{children}</span>
        </>
      ) : (
        children
      )}
    </p>
  )
}
