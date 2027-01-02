import { phoneDb } from '@/lib/phone-db'

/** Removes what this phone holds for one account. Other people's and a guest's own entries stay. */
export async function forgetOnPhone(owner: string) {
  const transaction = (await phoneDb()).transaction(['logs', 'body', 'plans', 'answers'], 'readwrite')
  for (const name of ['logs', 'body', 'plans'] as const) {
    const store = transaction.objectStore(name)
    for (let cursor = await store.index('owner').openCursor(owner); cursor; cursor = await cursor.continue()) await cursor.delete()
  }
  await transaction.objectStore('answers').delete(owner)
  await transaction.done
}
