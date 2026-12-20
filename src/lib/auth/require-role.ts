import 'server-only'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { getPathname } from '@/i18n/navigation'
import { getCurrentUser, type AppRole, type CurrentUser } from './current-user'
import { PATH_HEADER } from './path-header'
import { safeNextPath } from './safe-next-path'

/**
 * For pages. Signed-out visitors go to sign-in and come back afterwards; others see "not found".
 * This is for convenience: the database enforces the same rules on its own.
 */
export async function requireRole(allowed: AppRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) {
    const next = safeNextPath((await headers()).get(PATH_HEADER))
    redirect(getPathname({ href: { pathname: '/sign-in', query: { next } }, locale: await getLocale() }))
  }
  if (!allowed.includes(user.role)) notFound()
  return user
}
