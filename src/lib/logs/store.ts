import { phoneDb as db } from '@/lib/phone-db'
import type { LocalLog } from './types'

export async function saveLocal(log: LocalLog) {
  await (await db()).put('logs', log)
}

export async function logsOf(owner: string): Promise<LocalLog[]> {
  return (await db()).getAllFromIndex('logs', 'owner', owner)
}

export async function markSynced(id: string) {
  const database = await db()
  const log = await database.get('logs', id)
  if (log) await database.put('logs', { ...log, synced: true })
}

/** Gives logs to a new owner, as when a guest signs in. */
export async function changeOwner(ids: string[], owner: string) {
  const transaction = (await db()).transaction('logs', 'readwrite')
  for (const id of ids) {
    const log = await transaction.store.get(id)
    if (log) await transaction.store.put({ ...log, owner })
  }
  await transaction.done
}

export async function seenExercises(): Promise<Set<string>> {
  try {
    return new Set(await (await db()).getAllKeys('seen'))
  } catch {
    // Storage can be off, as in some private windows: then every exercise is new.
    return new Set()
  }
}

export async function markSeen(exerciseId: string) {
  try {
    await (await db()).put('seen', { exerciseId, at: new Date().toISOString() })
  } catch {
    // As above.
  }
}
