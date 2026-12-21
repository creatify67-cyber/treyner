import { NextResponse, type NextRequest } from 'next/server'
import { readAccess } from '@/lib/auth/current-user'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { createServerSupabase } from '@/lib/supabase/server'

/** Links in our emails and Google sign-in end here. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  if (code) {
    const supabase = await createServerSupabase()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if ((await readAccess(supabase))?.disabled) {
        await supabase.auth.signOut({ scope: 'local' })
        return NextResponse.redirect(new URL('/sign-in?link=disabled', origin))
      }
      return NextResponse.redirect(new URL(safeNextPath(searchParams.get('next')), origin))
    }
    // The other half of the code is a cookie in the browser that asked for the link.
    return NextResponse.redirect(new URL('/sign-in?link=other-browser', origin))
  }
  return NextResponse.redirect(new URL('/sign-in?link=expired', origin))
}
