'use server'

import { hasLocale } from 'next-intl'
import { cookies } from 'next/headers'
import { getPathname } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { authProblem } from '@/lib/auth/auth-problem'
import type { CodeFormState } from '@/lib/auth/code-actions'
import { getCurrentUser, readAccess } from '@/lib/auth/current-user'
import { providers } from '@/lib/auth/methods'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { getSettings } from '@/lib/settings/queries'
import { createServerSupabase } from '@/lib/supabase/server'
import { checkCode } from './codes'
import { telegramConfig } from './config'
import { idToken } from './keys'
import { REQUEST_COOKIE, requestOf } from './request'

/** The code from the bot opens the account of whoever the bot sent it to, or adds Telegram to the open one. */
export async function giveTelegramCode(_: CodeFormState, form: FormData): Promise<CodeFormState> {
  const text = (name: string) => String(form.get(name) ?? '')
  const problem = (name: Extract<CodeFormState, { status: 'problem' }>['problem']): CodeFormState => ({ status: 'problem', problem: name })
  const [wanted, next, adding] = [text('locale'), safeNextPath(text('next')), text('adding') === '1']
  const locale = hasLocale(routing.locales, wanted) ? wanted : routing.defaultLocale

  const code = text('code').replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) return problem('wrongCode')
  const [store, config, { flags }] = [await cookies(), telegramConfig(), await getSettings()]
  const secret = store.get(REQUEST_COOKIE)?.value
  if (!config || !flags.telegram) return problem('unknown')
  if (!secret) return problem('oldCode')
  if (adding) {
    const user = await getCurrentUser()
    // Staff who owe a code could otherwise leave themselves another way in with only a password.
    if (!user || user.code === 'needed') return problem('unknown')
  }

  const answer = await checkCode(requestOf(secret), code).catch((error: Error) => {
    console.error('The Telegram code could not be checked.', error.message)
    return null
  })
  if (!answer) return problem('unknown')
  if (answer.status !== 'right') return problem(answer.status === 'wrong' ? 'wrongCode' : 'oldCode')
  // The cookie stays: the code is used up, and without it this page would leave before the next one opens.

  const supabase = await createServerSupabase()
  const note = { provider: providers.telegram, token: idToken(config.key, config.issuer, answer.person) }
  if (adding) {
    const { error } = await supabase.auth.linkIdentity(note)
    if (error) console.error('Telegram could not be added.', error.code, error.message)
    const ways = !error ? 'added' : error.code === 'identity_already_exists' ? 'taken' : 'failed'
    return { status: 'done', next: getPathname({ href: { pathname: '/profile', query: { ways } }, locale }) }
  }

  const { error } = await supabase.auth.signInWithIdToken(note)
  if (error) {
    console.error('Supabase did not accept a Telegram sign-in.', error.code, error.message)
    return problem(authProblem(error))
  }
  const access = await readAccess(supabase)
  if (access?.disabled) {
    await supabase.auth.signOut({ scope: 'local' })
    return problem('disabled')
  }
  return { status: 'done', next: access && !access.agreed ? getPathname({ href: { pathname: '/welcome', query: { next } }, locale }) : next }
}
