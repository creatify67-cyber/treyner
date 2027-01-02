'use server'

import { hasLocale } from 'next-intl'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPathname } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { PRIVACY_VERSION } from '@/lib/privacy/policy'
import { createServerSupabase } from '@/lib/supabase/server'
import { authProblem, type AuthProblem } from './auth-problem'
import { readAccess } from './current-user'
import { safeNextPath } from './safe-next-path'

export type AuthState =
  | { status: 'idle' }
  /** Signed in or out: the page reloads so nothing from another account stays in memory. */
  | { status: 'done'; next: string }
  | { status: 'sent'; email: string }
  | { status: 'problem'; problem: AuthProblem; email: string }

const text = (form: FormData, name: string) => String(form.get(name) ?? '')

function readForm(form: FormData) {
  const locale = text(form, 'locale')
  return {
    email: text(form, 'email').trim(),
    password: text(form, 'password'),
    next: safeNextPath(text(form, 'next')),
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
  }
}

async function callbackUrl(next: string) {
  const list = await headers()
  const origin = list.get('origin') ?? `https://${list.get('host')}`
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password, next } = readForm(form)
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if ((await readAccess(supabase))?.disabled) {
    await supabase.auth.signOut({ scope: 'local' })
    return { status: 'problem', problem: 'disabled', email }
  }
  return { status: 'done', next }
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password, next } = readForm(form)
  if (form.get('consent') !== 'on') return { status: 'problem', problem: 'consent', email }
  if (password.length < 8) return { status: 'problem', problem: 'weakPassword', email }
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The database writes the consent down when it makes the account.
    options: { emailRedirectTo: await callbackUrl(next), data: { privacy_version: PRIVACY_VERSION } },
  })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if (data.session) return { status: 'done', next }
  // The same answer whether or not the address already has an account.
  return { status: 'sent', email }
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, locale } = readForm(form)
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await callbackUrl(getPathname({ href: '/new-password', locale })),
  })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  return { status: 'sent', email }
}

export async function setNewPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const { password, locale } = readForm(form)
  if (password.length < 8) return { status: 'problem', problem: 'weakPassword', email: '' }
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.updateUser({ password })
  // With an authenticator, a new password needs its code first.
  if (error?.code === 'insufficient_aal') {
    const query = { next: getPathname({ href: '/new-password', locale }) }
    return { status: 'done', next: getPathname({ href: { pathname: '/sign-in/code', query }, locale }) }
  }
  if (error) return { status: 'problem', problem: authProblem(error), email: '' }
  return { status: 'done', next: getPathname({ href: '/', locale }) }
}

export async function signInWithGoogle(form: FormData) {
  const { next, locale } = readForm(form)
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: await callbackUrl(next) },
  })
  redirect(error ? getPathname({ href: '/sign-in', locale }) : data.url)
}

/** Returns the home page, which the browser then loads afresh. */
export async function signOut(form: FormData): Promise<string> {
  const { locale } = readForm(form)
  const supabase = await createServerSupabase()
  await supabase.auth.signOut({ scope: 'local' })
  return getPathname({ href: '/', locale })
}
