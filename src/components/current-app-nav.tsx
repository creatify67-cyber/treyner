'use client'

import { usePathname } from '@/i18n/navigation'
import { AppNav } from './app-nav'

export function CurrentAppNav() {
  return <AppNav pathname={usePathname()} />
}
