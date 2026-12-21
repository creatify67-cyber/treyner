import { bodyFields, type BodyEntry, type LocalBody } from './types'

export const isCleared = (entry: BodyEntry) => bodyFields.every((field) => entry[field] === null)

/** The day itself, without what only this phone needs to know. */
export const toBodyEntry = ({ date, editedAt, weightKg, waistCm, chestCm, hipsCm, armCm, thighCm }: LocalBody): BodyEntry => ({
  date,
  editedAt,
  weightKg,
  waistCm,
  chestCm,
  hipsCm,
  armCm,
  thighCm,
})

export type ShownBody = BodyEntry & { waiting: boolean }

const editedLater = (a: BodyEntry, b: BodyEntry) => Date.parse(a.editedAt) - Date.parse(b.editedAt)

/** The account's days plus this phone's, newest day first. The newer edit of a day wins. Cleared days are left out. */
export function mergeBody(account: readonly BodyEntry[], phone: readonly LocalBody[]): ShownBody[] {
  const days = new Map<string, ShownBody>(account.map((entry) => [entry.date, { ...entry, waiting: false }]))
  for (const entry of phone) {
    const known = days.get(entry.date)
    const later = known ? editedLater(entry, known) : 1
    if (later > 0 || (later === 0 && !entry.synced)) days.set(entry.date, { ...toBodyEntry(entry), waiting: !entry.synced })
  }
  return [...days.values()].filter((entry) => !isCleared(entry)).sort((a, b) => b.date.localeCompare(a.date))
}

/** What the account keeps when a guest who recorded the same day signs in: the newer edit. */
export const adopt = (guest: LocalBody, own: LocalBody | undefined, owner: string): LocalBody =>
  own && editedLater(own, guest) >= 0 ? own : { ...guest, owner, synced: false }

/** The time to put on an edit: now, but always after the edit it replaces, even if this phone's clock is slow. */
export const editTime = (now: number, replaces?: BodyEntry) =>
  new Date(Math.max(now, replaces ? Date.parse(replaces.editedAt) + 1 : 0)).toISOString()

/** The weight of the newest day that has one. Expects the newest day first. */
export const newestWeight = (entries: readonly BodyEntry[]) => entries.find((entry) => entry.weightKg !== null) ?? null
