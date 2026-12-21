import 'server-only'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { getPathname } from '@/i18n/navigation'
import { getCurrentUser, isStaffAccount, type AppRole, type CurrentUser } from './current-user'
import { PATH_HEADER } from './path-header'
import { safeNextPath } from './safe-next-path'

async function sendTo(pathname: '/sign-in' | '/sign-in/code' | '/security', next: string): Promise<never> {
  redirect(getPathname({ href: { pathname, query: { next } }, locale: await getLocale() }))
}
const thisPage = async () => safeNextPath((await headers()).get(PATH_HEADER))

/** For pages. Signed-out visitors go to sign-in and come back afterwards, here or to `next`. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? sendTo('/sign-in', next ?? (await thisPage()))
}

/**
 * For pages. Staff who owe a code give it first; people without the role see "not found".
 * This is for convenience: the database enforces the same rules on its own.
 */
export async function requireRole(allowed: AppRole[]): Promise<CurrentUser> {
  const user = await requireUser()
  if (allowed.includes(user.role)) return user
  if (user.code !== 'ok') await sendTo(user.code === 'needed' ? '/sign-in/code' : '/security', await thisPage())
  notFound()
}

/** For the page where staff manage their authenticators. */
export async function requireStaffAccount(): Promise<CurrentUser> {
  const user = await requireUser()
  if (!isStaffAccount(user)) notFound()
  if (user.code === 'needed') await sendTo('/sign-in/code', await thisPage())
  return user
}
