// The admin pages speak of one time for everybody who runs the app: Tashkent, always UTC+5.

const AHEAD_MS = 5 * 3_600_000

/** "YYYY-MM-DDTHH:mm", as a date-and-time field takes it. */
export const toTashkent = (moment: string): string => new Date(Date.parse(moment) + AHEAD_MS).toISOString().slice(0, 16)
export const tashkentDay = (moment: string): string => toTashkent(moment).slice(0, 10)
export const tashkentTime = (moment: string): string => toTashkent(moment).slice(11)

/** The exact moment of a date-and-time field, or null for anything that is not one. */
export function fromTashkent(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const ms = Date.parse(`${value}Z`)
  // JavaScript turns February 30 into March 2.
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 16) !== value) return null
  return new Date(ms - AHEAD_MS).toISOString()
}
