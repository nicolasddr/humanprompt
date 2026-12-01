'use client'

import Link, { useLinkStatus } from 'next/link'
import type { ComponentProps } from 'react'
import './nav-progress.css'

function NavProgress() {
  const { pending } = useLinkStatus()
  if (!pending) return null
  return <span aria-hidden className="nav-progress" />
}

export default function AppLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <NavProgress />
    </Link>
  )
}
