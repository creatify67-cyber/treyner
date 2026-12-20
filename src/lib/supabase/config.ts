/** Null until the project keys are set, for example in CI. */
export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return url && key ? { url, key } : null
}

/** Only the server uses the session, so scripts in the page cannot read it. */
export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production' }
