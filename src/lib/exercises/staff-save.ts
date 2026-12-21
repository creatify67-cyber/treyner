import 'server-only'
import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { saveProblem } from './save-problem'
import type { SaveProblem, SaveResult } from './types'

// What every admin save has in common.

export const no = (reason: SaveProblem): { ok: false; reason: SaveProblem } => ({ ok: false, reason })

export async function isStaff() {
  const user = await getCurrentUser()
  return user?.role === 'editor' || user?.role === 'admin'
}

export const isAdmin = async () => (await getCurrentUser())?.role === 'admin'

export function finish(
  data: { updated_at: string } | null,
  error: { code?: string; message: string } | null,
): SaveResult {
  if (error) return no(saveProblem(error))
  // No row matched: someone saved a newer version first.
  if (!data) return no('conflict')
  refresh()
  return { ok: true, updatedAt: data.updated_at }
}
