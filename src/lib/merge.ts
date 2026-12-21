type Edited = { editedAt: string }

/** How much later `a` was edited than `b`; below zero when earlier. */
export const editedLater = (a: Edited, b: Edited) => Date.parse(a.editedAt) - Date.parse(b.editedAt)

/** The time to put on an edit: now, but always after the edit it replaces, even if this phone's clock is slow. */
export const editTime = (now: number, replaces?: Edited) =>
  new Date(Math.max(now, replaces ? Date.parse(replaces.editedAt) + 1 : 0)).toISOString()

/** The account's items plus this phone's. Of two with the same key, the newer edit wins. */
export function mergeByEdit<T extends Edited, P extends T & { synced: boolean }>(
  account: readonly T[],
  phone: readonly P[],
  key: (item: T) => string,
): (T & { waiting: boolean })[] {
  const items = new Map<string, T & { waiting: boolean }>(account.map((item) => [key(item), { ...item, waiting: false }]))
  for (const item of phone) {
    const known = items.get(key(item))
    const later = known ? editedLater(item, known) : 1
    if (later > 0 || (later === 0 && !item.synced)) items.set(key(item), { ...item, waiting: !item.synced })
  }
  return [...items.values()]
}
