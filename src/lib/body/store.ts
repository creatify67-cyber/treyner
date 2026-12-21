import { GUEST } from '@/lib/logs/types'
import { phoneDb } from '@/lib/phone-db'
import { adopt } from './rules'
import type { LocalBody } from './types'

export async function saveBody(entry: LocalBody) {
  await (await phoneDb()).put('body', entry)
}

export async function bodyOf(owner: string): Promise<LocalBody[]> {
  return (await phoneDb()).getAllFromIndex('body', 'owner', owner)
}

/** Marks a day as sent, unless it was edited again while it was on its way. */
export async function markBodySent({ owner, date, editedAt }: LocalBody) {
  const transaction = (await phoneDb()).transaction('body', 'readwrite')
  const stored = await transaction.store.get([owner, date])
  if (stored?.editedAt === editedAt) await transaction.store.put({ ...stored, synced: true })
  await transaction.done
}

/** Moves what a guest recorded on this phone into the account that signed in. */
export async function adoptGuestBody(owner: string) {
  const transaction = (await phoneDb()).transaction('body', 'readwrite')
  for (const entry of await transaction.store.index('owner').getAll(GUEST)) {
    await transaction.store.put(adopt(entry, await transaction.store.get([owner, entry.date]), owner))
    await transaction.store.delete([GUEST, entry.date])
  }
  await transaction.done
}
