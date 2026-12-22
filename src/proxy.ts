import { NextResponse, type NextRequest } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import { hasLocale } from 'next-intl'
import { LANGUAGE_COOKIE, routing, START_LANGUAGE } from './i18n/routing'
import { PATH_HEADER } from './lib/auth/path-header'
import { refreshSession } from './lib/supabase/refresh-session'

const chooseLanguage = createMiddleware(routing)
/** For the service worker, which keeps pages in several languages: the address decides, and the choice of language stays. */
const languageOfAddress = createMiddleware({ ...routing, localeDetection: false, localeCookie: false })

/** The app on the home screen starts in the language chosen last, at first in the one it was installed in. */
function startOfApp({ nextUrl, cookies, url }: NextRequest) {
  const installed = nextUrl.searchParams.get(START_LANGUAGE)
  if (nextUrl.pathname !== '/' || installed === null) return null
  const language = [cookies.get(LANGUAGE_COOKIE)?.value, installed].find((value) => hasLocale(routing.locales, value))
  return NextResponse.redirect(new URL(`/${language ?? ''}`, url))
}

export default async function proxy(request: NextRequest) {
  request.headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search)
  const withSession = await refreshSession(request)
  const start = startOfApp(request)
  if (start) return withSession(start)
  return withSession((request.headers.has('x-treyner-save') ? languageOfAddress : chooseLanguage)(request))
}

export const config = {
  // Everything except API routes, sign-in callbacks, Next.js internals and files with an extension.
  matcher: '/((?!api|auth/|_next|_vercel|.*\\..*).*)',
}
