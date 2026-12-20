'use server'

import { hasLocale } from 'next-intl'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPathname } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { createServerSupabase } from '@/lib/supabase/server'
import { authProblem, type AuthProblem } from './auth-problem'
import { safeNextPath } from './safe-next-path'

export type AuthState =
  | { status: 'idle' }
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
  redirect(next)
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password, next } = readForm(form)
  if (password.length < 8) return { status: 'problem', problem: 'weakPassword', email }
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: await callbackUrl(next) },
  })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if (data.session) redirect(next)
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
  if (error) return { status: 'problem', problem: authProblem(error), email: '' }
  redirect(getPathname({ href: '/', locale }))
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

export async function signOut(form: FormData) {
  const { locale } = readForm(form)
  const supabase = await createServerSupabase()
  await supabase.auth.signOut({ scope: 'local' })
  redirect(getPathname({ href: '/', locale }))
}
