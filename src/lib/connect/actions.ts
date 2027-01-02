'use server'

import { redirect } from 'next/navigation'
import { hasLocale } from 'next-intl'
import { getPathname } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { isId } from '@/lib/exercises/parse'
import { createServerSupabase } from '@/lib/supabase/server'
import { readRequest } from './apps'

/** A new read-only code for the signed-in person's training, or null when it could not be made. */
export async function createTrainingLink(): Promise<string | null> {
  if (!(await getCurrentUser())) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('create_training_link')
  return error ? null : (data as string)
}

/** Ends the signed-in person's code. */
export async function endTrainingLink(): Promise<boolean> {
  const user = await getCurrentUser()
  if (!user) return false
  const supabase = await createServerSupabase()
  return !(await supabase.from('training_links').delete().eq('user_id', user.id)).error
}

/**
 * The answer on the Allow screen: sign in and share workouts, sign in only, or no. Goes back to the app
 * that asked. Which app it is comes from Supabase, never from the page.
 */
export async function answerApp(form: FormData) {
  const wanted = form.get('locale')
  const locale = hasLocale(routing.locales, wanted) ? wanted : routing.defaultLocale
  const id = String(form.get('request') ?? '')
  const answer = form.get('answer')
  const failed = getPathname({ href: { pathname: '/connect', query: { authorization_id: id, failed: '1' } }, locale })
  const user = await getCurrentUser()
  if (!user) redirect(failed)
  const request = await readRequest(id)
  if (request.kind === 'known') redirect(request.address)
  if (request.kind === 'gone') redirect(failed)

  const supabase = await createServerSupabase()
  if (answer === 'no') {
    const { data, error } = await supabase.auth.oauth.denyAuthorization(id)
    redirect(error ? failed : data.redirect_url)
  }
  if (answer !== 'share' && answer !== 'only') redirect(failed)
  // First what may be seen, then the way in: an app can never come in before the choice is stored.
  const stored = await supabase.from('app_sharing').upsert({ user_id: user.id, app: request.app.id, training: answer === 'share' })
  if (stored.error) redirect(failed)
  const { data, error } = await supabase.auth.oauth.approveAuthorization(id)
  redirect(error ? failed : data.redirect_url)
}

/** Switches sharing workouts with one app on or off. The person stays signed in there. */
export async function setSharing(app: string, training: boolean): Promise<boolean> {
  const user = await getCurrentUser()
  if (!user || typeof app !== 'string' || !isId(app) || typeof training !== 'boolean') return false
  const supabase = await createServerSupabase()
  return !(await supabase.from('app_sharing').upsert({ user_id: user.id, app, training })).error
}

/** Ends an app's sign-in and everything it could see, at once. */
export async function disconnectApp(app: string): Promise<boolean> {
  const user = await getCurrentUser()
  if (!user || typeof app !== 'string' || !isId(app)) return false
  const supabase = await createServerSupabase()
  const hidden = await supabase.from('app_sharing').delete().eq('user_id', user.id).eq('app', app)
  const ended = await supabase.auth.oauth.revokeGrant({ clientId: app })
  return !hidden.error && !ended.error
}
