import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { LocalBody } from '@/lib/body/types'
import type { LocalLog } from '@/lib/logs/types'

// What people record is written here first, so nothing is lost without a connection.

interface Schema extends DBSchema {
  logs: { key: string; value: LocalLog; indexes: { owner: string } }
  /** Exercises whose learn card was shown on this phone. */
  seen: { key: string; value: { exerciseId: string; at: string } }
  /** Weight and measurements, one entry per owner and day. */
  body: { key: [owner: string, date: string]; value: LocalBody; indexes: { owner: string } }
}

let opening: Promise<IDBPDatabase<Schema>> | null = null
const forget = () => {
  opening = null
}

export const phoneDb = () =>
  (opening ??= openDB<Schema>('treyner', 2, {
    upgrade(database, from) {
      if (from < 1) {
        database.createObjectStore('logs', { keyPath: 'id' }).createIndex('owner', 'owner')
        database.createObjectStore('seen', { keyPath: 'exerciseId' })
      }
      if (from < 2) database.createObjectStore('body', { keyPath: ['owner', 'date'] }).createIndex('owner', 'owner')
    },
    // Another tab runs a newer version of the app: let go, or it waits for ever.
    blocking(_current, _blocked, event) {
      ;(event.target as IDBDatabase).close()
      forget()
    },
    terminated: forget,
  }))
