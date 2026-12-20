import type { NextRequest } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'
import { PATH_HEADER } from './lib/auth/path-header'
import { refreshSession } from './lib/supabase/refresh-session'

const chooseLanguage = createMiddleware(routing)

export default async function proxy(request: NextRequest) {
  request.headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search)
  const withSession = await refreshSession(request)
  return withSession(chooseLanguage(request))
}

export const config = {
  // Everything except API routes, sign-in callbacks, Next.js internals and files with an extension.
  matcher: '/((?!api|auth/|_next|_vercel|.*\\..*).*)',
}
