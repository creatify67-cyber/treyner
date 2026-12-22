import { createServerClient, type CookieOptions } from '@supabase/ssr'
import type { NextRequest, NextResponse } from 'next/server'
import { cookieOptions, supabaseConfig } from './config'

type Cookie = { name: string; value: string; options: CookieOptions }

/** Tells the service worker whose page it is, so it never keeps one person's pages for another. */
const ACCOUNT_HEADER = 'x-treyner-account'
const NOBODY = 'guest'

/**
 * Renews an expiring session before the page renders.
 * Returns a function that passes the new cookies, and whose page it is, on to the browser.
 */
export async function refreshSession(request: NextRequest) {
  const changed: Cookie[] = []
  const extraHeaders: Record<string, string> = {}
  const config = supabaseConfig()
  let account: string | undefined = NOBODY
  const hasSession = request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))

  if (config && hasSession) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list, headers) {
          for (const { name, value } of list) request.cookies.set(name, value)
          changed.push(...list)
          Object.assign(extraHeaders, headers)
        },
      },
    })
    const { data, error } = await supabase.auth.getClaims()
    // When that could not be checked, nobody is named, and the page is not kept.
    account = data?.claims.sub ?? (error ? undefined : NOBODY)
  }

  return <T extends NextResponse>(response: T): T => {
    for (const { name, value, options } of changed) response.cookies.set(name, value, options)
    for (const [name, value] of Object.entries(extraHeaders)) response.headers.set(name, value)
    if (account) response.headers.set(ACCOUNT_HEADER, account)
    return response
  }
}
