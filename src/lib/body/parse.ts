import { bodyFields, bodyLimits, type BodyEntry, type BodyField } from './types'

const inLimits = (field: BodyField, value: number) => value >= bodyLimits[field][0] && value <= bodyLimits[field][1]

/** Reads what a person typed, with a decimal comma or point. Nothing typed is null. */
export function parseMeasure(field: BodyField, text: string): number | null | 'invalid' {
  const typed = text.trim()
  if (!typed) return null
  const pattern = field === 'weightKg' ? /^\d{1,3}([.,]\d{1,2})?$/ : /^\d{1,3}([.,]\d)?$/
  if (!pattern.test(typed)) return 'invalid'
  const value = Number(typed.replace(',', '.'))
  return inLimits(field, value) ? value : 'invalid'
}

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)

export const MAX_ENTRIES = 50

function parseBodyEntry(value: unknown): BodyEntry | null {
  if (typeof value !== 'object' || value === null) return null
  const fields = value as Record<string, unknown>
  const { date, editedAt } = fields
  if (!isDay(date) || typeof editedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(editedAt) || Number.isNaN(Date.parse(editedAt))) {
    return null
  }
  const measures = {} as Record<BodyField, number | null>
  for (const field of bodyFields) {
    const measure = fields[field]
    if (measure !== null && !(typeof measure === 'number' && inLimits(field, measure))) return null
    measures[field] = measure
  }
  return { date, editedAt, ...measures }
}

/** The phone sends these, so nothing is taken on trust. Odd entries are left out; null means the whole message is odd. */
export function parseBodyEntries(value: unknown): BodyEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) return null
  return value.map(parseBodyEntry).filter((entry) => entry !== null)
}
