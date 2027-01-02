import { hasLocale } from 'next-intl'
import { NextResponse, type NextRequest } from 'next/server'
import { getPathname } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { readAccess } from '@/lib/auth/current-user'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { createServerSupabase } from '@/lib/supabase/server'

/** Telegram, Google and the links in our emails end here. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const [code, wanted, adding] = [searchParams.get('code'), searchParams.get('locale'), searchParams.has('adding')]
  const locale = hasLocale(routing.locales, wanted) ? wanted : routing.defaultLocale
  const next = safeNextPath(searchParams.get('next'))
  const go = (pathname: '/sign-in' | '/welcome' | '/profile', query: Record<string, string>) =>
    NextResponse.redirect(new URL(getPathname({ href: { pathname, query }, locale }), origin))

  if (!code) {
    // Somebody who changed their mind at Telegram or Google comes back with "access_denied".
    const reason = searchParams.get('error_code') ?? searchParams.get('error')
    if (adding) return go('/profile', { ways: reason === 'identity_already_exists' ? 'taken' : reason === 'access_denied' ? 'cancelled' : 'failed' })
    return go('/sign-in', { ...(next !== '/' && { next }), link: reason === 'access_denied' ? 'cancelled' : reason === 'otp_expired' || !reason ? 'expired' : 'failed' })
  }

  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  // The other half of the code is a cookie in the browser that started.
  if (error) return adding ? go('/profile', { ways: 'failed' }) : go('/sign-in', { link: 'other-browser' })
  const access = await readAccess(supabase)
  if (access?.disabled) {
    await supabase.auth.signOut({ scope: 'local' })
    return go('/sign-in', { link: 'disabled' })
  }
  if (adding) {
    // Somebody who came with Telegram gets the email Google verified. It is extra: without it the way in works too.
    await supabase.rpc('take_verified_email')
    return go('/profile', { ways: 'added' })
  }
  if (access && !access.agreed) return go('/welcome', { next })
  return NextResponse.redirect(new URL(next, origin))
}
