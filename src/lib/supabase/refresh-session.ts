import { createServerClient, type CookieOptions } from '@supabase/ssr'
import type { NextRequest, NextResponse } from 'next/server'
import { cookieOptions, supabaseConfig } from './config'

type Cookie = { name: string; value: string; options: CookieOptions }

/**
 * Renews an expiring session before the page renders.
 * Returns a function that passes the new cookies on to the browser.
 */
export async function refreshSession(request: NextRequest) {
  const changed: Cookie[] = []
  const extraHeaders: Record<string, string> = {}
  const config = supabaseConfig()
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
    await supabase.auth.getClaims()
  }

  return <T extends NextResponse>(response: T): T => {
    for (const { name, value, options } of changed) response.cookies.set(name, value, options)
    for (const [name, value] of Object.entries(extraHeaders)) response.headers.set(name, value)
    return response
  }
}
