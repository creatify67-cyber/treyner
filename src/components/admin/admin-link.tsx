'use client'

import type { ReactNode } from 'react'
import { Link, usePathname } from '@/i18n/navigation'

export function AdminLink({ href, children }: { href: string; children: ReactNode }) {
  const current = usePathname().startsWith(href)
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className="rounded-lg px-3 py-2 hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
    >
      {children}
    </Link>
  )
}
