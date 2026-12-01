'use client'

import { useFormStatus } from 'react-dom'
import { buttonClass, type ButtonOptions } from './ui/button'

export function SubmitButton({
  children,
  pendingText,
  variant = 'primary',
  size,
  fullWidth,
  className,
  ...rest
}: {
  children: React.ReactNode
  pendingText?: React.ReactNode
} & ButtonOptions &
  React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus()

  return (
    <button
      type="submit"
      className={buttonClass(variant, { size, fullWidth, className })}
      disabled={pending}
      aria-busy={pending}
      {...rest}
    >
      {pending && pendingText != null ? pendingText : children}
    </button>
  )
}
