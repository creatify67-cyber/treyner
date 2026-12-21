'use server'

import { createServerSupabase } from '@/lib/supabase/server'
import { authProblem, type AuthProblem } from './auth-problem'
import { getCurrentUser, isStaffAccount } from './current-user'
import { safeNextPath } from './safe-next-path'

export type CodeFormState =
  | { status: 'idle' }
  /** The page reloads, so nothing from before the code stays in memory. */
  | { status: 'done'; next: string }
  | { status: 'problem'; problem: AuthProblem }

const readCode = (form: FormData) => String(form.get('code') ?? '').replace(/\s/g, '')
const isCode = (code: string) => /^\d{6}$/.test(code)
const nextOf = (form: FormData) => safeNextPath(String(form.get('next') ?? ''))
const wrong: CodeFormState = { status: 'problem', problem: 'wrongCode' }

/** Checks a code against every authenticator the person has. */
export async function giveCode(_: CodeFormState, form: FormData): Promise<CodeFormState> {
  const code = readCode(form)
  if (!isCode(code)) return wrong
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.mfa.listFactors()
  let problem: AuthProblem = 'unknown'
  for (const { id } of data?.totp ?? []) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code })
    if (!error) return { status: 'done', next: nextOf(form) }
    problem = authProblem(error)
  }
  return { status: 'problem', problem }
}

/** Makes a new authenticator, which counts only once a code from it is confirmed. */
export async function startAuthenticator(): Promise<{ id: string; qr: string; secret: string } | null> {
  const user = await getCurrentUser()
  if (!user || !isStaffAccount(user)) return null
  const supabase = await createServerSupabase()
  // Ones that were started and never confirmed.
  const { data: existing } = await supabase.auth.mfa.listFactors()
  for (const factor of existing?.all ?? []) {
    if (factor.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: factor.id })
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    issuer: 'TREYNER',
    // Has to differ from the others the person has.
    friendlyName: new Date().toISOString(),
  })
  return error ? null : { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

export async function confirmAuthenticator(_: CodeFormState, form: FormData): Promise<CodeFormState> {
  const code = readCode(form)
  if (!isCode(code)) return wrong
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: String(form.get('id') ?? ''), code })
  return error ? { status: 'problem', problem: authProblem(error) } : { status: 'done', next: nextOf(form) }
}

/** Supabase allows this only to somebody who gave a code. */
export async function removeAuthenticator(id: string): Promise<boolean> {
  if (typeof id !== 'string') return false
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
  if (error) return false
  // The session still says a code was given; a new one says what is true now.
  await supabase.auth.refreshSession()
  return true
}
