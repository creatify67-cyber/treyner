import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'

export type ConnectedApp = { id: string; name: string; sharing: boolean }

/** Apps the signed-in person allowed, and whether each may see their workouts. Empty while "Sign in with Treyner" is off. */
export async function listApps(): Promise<ConnectedApp[]> {
  const supabase = await createServerSupabase()
  const [grants, choices] = await Promise.all([supabase.auth.oauth.listGrants(), supabase.from('app_sharing').select('app, training')])
  const sharing = new Map((choices.data ?? []).map(({ app, training }) => [app as string, training as boolean]))
  return (grants.data ?? []).map(({ client }) => ({ id: client.id, name: client.name, sharing: sharing.get(client.id) ?? false }))
}

/** The older connection, by a code. Stays until the new way is proven. */
export async function hasTrainingCode(userId: string): Promise<boolean> {
  const supabase = await createServerSupabase()
  const { data } = await supabase.from('training_links').select('created_at').eq('user_id', userId).maybeSingle()
  return Boolean(data)
}

export type AppRequest =
  | { kind: 'ask'; id: string; app: { id: string; name: string }; returnsTo: string }
  /** The person allowed this app before, so there is nothing to ask. */
  | { kind: 'known'; address: string }
  | { kind: 'gone' }

/** What an app is asking, from the id Supabase put in the address. */
export async function readRequest(id: string): Promise<AppRequest> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id)
  if (error || !data) return { kind: 'gone' }
  if (!('authorization_id' in data)) return { kind: 'known', address: data.redirect_url }
  return { kind: 'ask', id, app: { id: data.client.id, name: data.client.name }, returnsTo: new URL(data.redirect_uri).host }
}
