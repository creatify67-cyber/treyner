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

/**
 * The account's days plus this phone's, newest first. An entry not sent yet is the latest word; one
 * already sent only fills in until the account's own copy is loaded. Cleared days are left out.
 */
export function mergeBody(account: readonly BodyEntry[], phone: readonly LocalBody[]): ShownBody[] {
  const days = new Map<string, ShownBody>(account.map((entry) => [entry.date, { ...entry, waiting: false }]))
  for (const entry of phone) {
    if (!entry.synced || !days.has(entry.date)) days.set(entry.date, { ...toBodyEntry(entry), waiting: !entry.synced })
  }
  return [...days.values()].filter((entry) => !isCleared(entry)).sort((a, b) => b.date.localeCompare(a.date))
}

/** What the account keeps when a guest who recorded the same day signs in: the newer edit. */
export const adopt = (guest: LocalBody, own: LocalBody | undefined, owner: string): LocalBody =>
  own && Date.parse(own.editedAt) >= Date.parse(guest.editedAt) ? own : { ...guest, owner, synced: false }
