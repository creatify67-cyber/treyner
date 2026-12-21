import { syncNow } from '@/lib/logs/sync'
import { GUEST } from '@/lib/logs/types'
import { editedLater, editTime } from '@/lib/merge'
import { uploadBody } from './actions'
import { saveBody } from './store'
import type { BodyEntry, DayValues } from './types'

/**
 * Keeps a day of weight and measurements on the phone and sends it on. Says where it was kept: only
 * the account when this phone has no storage, or nowhere.
 */
export async function recordBody(
  owner: string,
  values: DayValues,
  known: readonly BodyEntry[],
): Promise<'phone' | 'account' | 'nowhere'> {
  const replaces = known.filter((entry) => entry.date === values.date).sort(editedLater).at(-1)
  const entry = { ...values, editedAt: editTime(Date.now(), replaces) }
  try {
    await saveBody({ ...entry, owner, synced: false })
  } catch {
    const sent = owner === GUEST ? null : await uploadBody([entry], owner).catch(() => null)
    return sent?.stored.includes(entry.date) ? 'account' : 'nowhere'
  }
  if (owner !== GUEST) void syncNow(owner)
  return 'phone'
}
