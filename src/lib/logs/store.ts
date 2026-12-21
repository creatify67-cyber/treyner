import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { LocalLog } from './types'

// Everything a workout leaves behind is written here first, so nothing is lost without a connection.

interface Schema extends DBSchema {
  logs: { key: string; value: LocalLog; indexes: { owner: string } }
  /** Exercises whose learn card was shown on this phone. */
  seen: { key: string; value: { exerciseId: string; at: string } }
}

let opening: Promise<IDBPDatabase<Schema>> | null = null
const db = () =>
  (opening ??= openDB<Schema>('treyner', 1, {
    upgrade(database) {
      database.createObjectStore('logs', { keyPath: 'id' }).createIndex('owner', 'owner')
      database.createObjectStore('seen', { keyPath: 'exerciseId' })
    },
  }))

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
