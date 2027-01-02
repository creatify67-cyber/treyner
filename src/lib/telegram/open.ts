import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { newSecret, REQUEST_COOKIE, REQUEST_SECONDS } from './request'

/** To the page where the code goes. `adding`: to the account that is open. */
export async function askTelegram(locale: Locale, query: { next: string } | { adding: '1' }): Promise<never> {
  const store = await cookies()
  store.set(REQUEST_COOKIE, newSecret(), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: REQUEST_SECONDS, path: '/' })
  redirect(getPathname({ href: { pathname: '/sign-in/telegram', query }, locale }))
}
