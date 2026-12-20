import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { cookieOptions, supabaseConfig } from './config'

/** Acts as the person making this request, so the database rules apply to them. */
export async function createServerSupabase() {
  const config = supabaseConfig()
  if (!config) throw new Error('Supabase keys are missing. See .env.example.')
  // The client checks the clock for expired sessions, which Next.js forbids before a real request.
  await connection()
  const store = await cookies()

  return createServerClient(config.url, config.key, {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options)
        } catch {
          // Pages cannot set cookies. The proxy has already refreshed the session.
        }
      },
    },
  })
}
