import 'server-only'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getPathname } from '@/i18n/navigation'
import { supabaseConfig } from '@/lib/supabase/config'
import { createServerSupabase } from '@/lib/supabase/server'
import { wayOf, type Way } from './methods'
import { PATH_HEADER } from './path-header'
import { safeNextPath } from './safe-next-path'

export type AppRole = 'user' | 'editor' | 'admin'
/** What staff still owe: nothing, the code of their authenticator, or adding one. */
export type CodeState = 'ok' | 'needed' | 'setup'
export type CurrentUser = {
  id: string
  /** Null for people who came with Telegram, which does not tell. */
  email: string | null
  /** The name Telegram or Google gave. */
  name: string | null
  /** What the database lets them do now: staff who owe a code are ordinary users until they give it. */
  role: AppRole
  code: CodeState
  ways: { way: Way; name: string | null }[]
}
export type Account = CurrentUser & { agreed: boolean; joined: string }

type Access = { role: AppRole; disabled: boolean; code: CodeState; agreed: boolean }

/** The signed-in person's own access, or null when it could not be read. */
export async function readAccess(supabase: Awaited<ReturnType<typeof createServerSupabase>>) {
  const { data } = await supabase.rpc('my_access').maybeSingle<Access>()
  return data
}

const words = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : null)
type Given = Record<string, unknown> | undefined
const nameIn = (given: Given) => words(given?.full_name) ?? words(given?.name)

/**
 * The signed-in person, checked with Supabase, or null; also before they agreed to the privacy policy.
 * A disabled account counts as signed out. Only for what has to work before somebody agrees: everything
 * else asks getCurrentUser().
 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!supabaseConfig()) return null
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null

  const { id, email, created_at: joined, user_metadata: given, identities = [] } = data.user
  const access = await readAccess(supabase)
  if (access?.disabled) return null
  const ways = identities.flatMap((identity) => {
    const way = wayOf(identity.provider)
    return way ? [{ way, name: (way === 'telegram' ? null : words(identity.identity_data?.email)) ?? nameIn(identity.identity_data) }] : []
  })
  return {
    id,
    email: email || null,
    name: nameIn(given),
    role: access?.code === 'ok' ? access.role : 'user',
    code: access?.code ?? 'ok',
    ways,
    // When it could not be read, the database still refuses to save anything for somebody who did not agree.
    agreed: access?.agreed ?? true,
    joined,
  }
})

/** Pages that open before somebody agreed: the question itself, and the text it is about. */
const BEFORE_AGREEING = /^(\/(ru|en))?\/(welcome|privacy)([/?]|$)/

/** The signed-in person who agreed to the privacy policy, or null. Anybody signed in who did not is asked first. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const account = await getAccount()
  if (!account || account.agreed) return account
  const here = safeNextPath((await headers()).get(PATH_HEADER))
  if (BEFORE_AGREEING.test(here)) return null
  return redirect(getPathname({ href: { pathname: '/welcome', query: { next: here } }, locale: await getLocale() }))
})

/** What to call somebody: their email, or the name Telegram gave, or a few letters that admins can look up. */
export const labelOf = ({ id, email, name }: { id: string; email: string | null; name: string | null }) => email ?? name ?? id.slice(0, 8)

/** Editors and admins, also before they give their code. */
export const isStaffAccount = (user: CurrentUser) => user.role !== 'user' || user.code !== 'ok'
