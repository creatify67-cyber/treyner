import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { connection } from 'next/server'
import { supabaseConfig } from '@/lib/supabase/config'

/** A visitor's view of the database: no cookies, so it only ever sees published content. */
export async function visitorSupabase() {
  const config = supabaseConfig()
  if (!config) return null
  // The client checks the clock, which Next.js allows only once a real request has arrived.
  await connection()
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
