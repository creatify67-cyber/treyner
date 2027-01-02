'use server'

import { hasLocale } from 'next-intl'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPathname } from '@/i18n/navigation'
import { routing, type Locale } from '@/i18n/routing'
import { PRIVACY_VERSION } from '@/lib/privacy/policy'
import { createServerSupabase } from '@/lib/supabase/server'
import { getSettings } from '@/lib/settings/queries'
import { askTelegram } from '@/lib/telegram/open'
import { authProblem, type AuthProblem } from './auth-problem'
import { getCurrentUser, readAccess } from './current-user'
import { isMethod, providers } from './methods'
import { safeNextPath } from './safe-next-path'
import { ownWays } from './ways'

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
    // From the check against bots, where it is switched on.
    captchaToken: text(form, 'cf-turnstile-response') || undefined,
  }
}

/** `adding`: the person is signed in already and adds another way in. */
async function callbackUrl(next: string, locale: Locale, adding = false) {
  const list = await headers()
  const origin = list.get('origin') ?? `https://${list.get('host')}`
  return `${origin}/auth/callback?${new URLSearchParams({ next, locale, ...(adding && { adding: '1' }) })}`
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password, next, captchaToken } = readForm(form)
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if ((await readAccess(supabase))?.disabled) {
    await supabase.auth.signOut({ scope: 'local' })
    return { status: 'problem', problem: 'disabled', email }
  }
  return { status: 'done', next }
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, password, next, locale, captchaToken } = readForm(form)
  if (!(await getSettings()).flags.emailSignUp) return { status: 'problem', problem: 'unknown', email }
  if (form.get('consent') !== 'on') return { status: 'problem', problem: 'consent', email }
  if (password.length < 8) return { status: 'problem', problem: 'weakPassword', email }
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The database writes the consent down when it makes the account.
    options: { emailRedirectTo: await callbackUrl(next, locale), captchaToken, data: { privacy_version: PRIVACY_VERSION } },
  })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if (data.session) return { status: 'done', next }
  // The same answer whether or not the address already has an account.
  return { status: 'sent', email }
}

/** Sends a code instead of a link, because a link works only in the browser that asked for it. */
export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, captchaToken } = readForm(form)
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.resetPasswordForEmail(email, { captchaToken })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  // The same answer whether or not the address has an account.
  return { status: 'sent', email }
}

/** The code from the email signs the person in, so that they can choose a new password. */
export async function giveResetCode(_: AuthState, form: FormData): Promise<AuthState> {
  const { email, locale } = readForm(form)
  const token = text(form, 'code').replace(/\s/g, '')
  if (!/^\d{6}$/.test(token)) return { status: 'problem', problem: 'wrongCode', email }
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' })
  if (error) return { status: 'problem', problem: authProblem(error), email }
  if ((await readAccess(supabase))?.disabled) {
    await supabase.auth.signOut({ scope: 'local' })
    return { status: 'problem', problem: 'disabled', email }
  }
  return { status: 'done', next: getPathname({ href: '/new-password', locale }) }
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

/** With two accounts at Google, people choose every time instead of getting the one used last. */
const googleOptions = { queryParams: { prompt: 'select_account' } }

/**
 * To the page where the code from our Telegram bot goes, or to Google, which sends the person back to
 * /auth/callback. The first time makes the account.
 */
export async function signInWith(form: FormData) {
  const { next, locale } = readForm(form)
  const method = form.get('method')
  const failed = getPathname({ href: { pathname: '/sign-in', query: { next, link: 'failed' } }, locale })
  if (!isMethod(method) || !(await getSettings()).flags[method]) redirect(failed)
  if (method === 'telegram') return askTelegram(locale, { next })
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: providers[method],
    options: { ...googleOptions, redirectTo: await callbackUrl(next, locale) },
  })
  redirect(error ? failed : data.url)
}

const profile = (locale: Locale, ways: 'failed' | 'removed') => getPathname({ href: { pathname: '/profile', query: { ways } }, locale })

/** Adds Telegram or Google to the account somebody is signed in to. Supabase refuses one that opens another account. */
export async function addWay(form: FormData) {
  const { locale } = readForm(form)
  const method = form.get('method')
  const user = await getCurrentUser()
  const next = getPathname({ href: '/profile', locale })
  if (!user) redirect(getPathname({ href: { pathname: '/sign-in', query: { next } }, locale }))
  // Otherwise whoever knows only a password of staff could leave themselves another way in.
  if (user.code === 'needed') redirect(getPathname({ href: { pathname: '/sign-in/code', query: { next } }, locale }))
  if (!isMethod(method) || !(await getSettings()).flags[method]) redirect(profile(locale, 'failed'))
  if (method === 'telegram') return askTelegram(locale, { adding: '1' })
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.linkIdentity({
    provider: providers[method],
    options: { ...googleOptions, redirectTo: await callbackUrl(next, locale, true) },
  })
  redirect(error ? profile(locale, 'failed') : data.url)
}

/** Removes one, never the last that works. Supabase checks that one is left; this also that it can be used. */
export async function removeWay(form: FormData) {
  const { locale } = readForm(form)
  const method = form.get('method')
  const [user, { flags }] = await Promise.all([getCurrentUser(), getSettings()])
  if (!user) redirect(getPathname({ href: '/sign-in', locale }))
  if (user.code === 'needed') {
    redirect(getPathname({ href: { pathname: '/sign-in/code', query: { next: getPathname({ href: '/profile', locale }) } }, locale }))
  }
  if (!isMethod(method) || !ownWays(user.ways, flags).some(({ way, removable }) => way === method && removable)) redirect(profile(locale, 'failed'))
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getUserIdentities()
  const identity = data?.identities.find(({ provider }) => provider === providers[method])
  const error = identity ? (await supabase.auth.unlinkIdentity(identity)).error : true
  redirect(profile(locale, error ? 'failed' : 'removed'))
}

/** Returns the home page, which the browser then loads afresh. */
export async function signOut(form: FormData): Promise<string> {
  const { locale } = readForm(form)
  const supabase = await createServerSupabase()
  await supabase.auth.signOut({ scope: 'local' })
  return getPathname({ href: '/', locale })
}
