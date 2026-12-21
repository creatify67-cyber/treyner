export const bodyFields = ['weightKg', 'waistCm', 'chestCm', 'hipsCm', 'armCm', 'thighCm'] as const
export type BodyField = (typeof bodyFields)[number]

/** Lowest and highest values, as the database has them. */
export const bodyLimits: Record<BodyField, readonly [number, number]> = {
  weightKg: [20, 400],
  waistCm: [10, 300],
  chestCm: [10, 300],
  hipsCm: [10, 300],
  armCm: [10, 300],
  thighCm: [10, 300],
}

/** One day's weight and measurements. All empty means the day was cleared. */
export type BodyEntry = { date: string; editedAt: string } & Record<BodyField, number | null>

/** An entry on this phone. `owner` is a user id, or GUEST. */
export type LocalBody = BodyEntry & { owner: string; synced: boolean }

export type DayValues = Omit<BodyEntry, 'editedAt'>
