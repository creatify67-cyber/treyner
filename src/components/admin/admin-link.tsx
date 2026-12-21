'use client'

import type { ReactNode } from 'react'
import { Link, usePathname } from '@/i18n/navigation'

type Props = { href: string; children: ReactNode; /** For a page whose address begins the others'. */ exact?: boolean }

export function AdminLink({ href, children, exact = false }: Props) {
  const pathname = usePathname()
  const current = exact ? pathname === href : pathname.startsWith(href)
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
