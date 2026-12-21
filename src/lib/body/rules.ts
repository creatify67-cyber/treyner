import { editedLater, mergeByEdit } from '@/lib/merge'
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

/** The account's days plus this phone's, newest day first. The newer edit of a day wins. Cleared days are left out. */
export const mergeBody = (account: readonly BodyEntry[], phone: readonly LocalBody[]): ShownBody[] =>
  mergeByEdit(account, phone, (entry) => entry.date)
    .filter((entry) => !isCleared(entry))
    .sort((a, b) => b.date.localeCompare(a.date))

/** What the account keeps when a guest who recorded the same day signs in: the newer edit. */
export const adopt = (guest: LocalBody, own: LocalBody | undefined, owner: string): LocalBody =>
  own && editedLater(own, guest) >= 0 ? own : { ...guest, owner, synced: false }

/** The weight of the newest day that has one. Expects the newest day first. */
export const newestWeight = (entries: readonly BodyEntry[]) => entries.find((entry) => entry.weightKg !== null) ?? null
