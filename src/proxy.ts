import type { NextRequest } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'
import { PATH_HEADER } from './lib/auth/path-header'
import { refreshSession } from './lib/supabase/refresh-session'

const chooseLanguage = createMiddleware(routing)
/** For the service worker, which keeps pages in several languages: the address decides, and the choice of language stays. */
const languageOfAddress = createMiddleware({ ...routing, localeDetection: false, localeCookie: false })

export default async function proxy(request: NextRequest) {
  request.headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search)
  const withSession = await refreshSession(request)
  return withSession((request.headers.has('x-treyner-save') ? languageOfAddress : chooseLanguage)(request))
}

export const config = {
  // Everything except API routes, sign-in callbacks, Next.js internals and files with an extension.
  matcher: '/((?!api|auth/|_next|_vercel|.*\\..*).*)',
}
