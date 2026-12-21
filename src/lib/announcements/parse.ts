import { isId } from '@/lib/exercises/parse'
import { fromTashkent } from '@/lib/tashkent'
import { isRecord } from '@/lib/workouts/parse'
import { audiences, type Audience } from './types'

/** Who sees it and when, with times as a date-and-time field gives them. No end is ''. */
export function parseAnnouncement(value: unknown) {
  if (!isRecord(value) || !isId(value.id) || typeof value.startsAt !== 'string' || typeof value.endsAt !== 'string') return null
  const audience = audiences.find((item) => item === value.audience) as Audience | undefined
  const starts_at = fromTashkent(value.startsAt)
  const ends_at = value.endsAt === '' ? null : fromTashkent(value.endsAt)
  if (!audience || !starts_at || (value.endsAt !== '' && !ends_at) || (ends_at && ends_at <= starts_at)) return null
  return { id: value.id, audience, starts_at, ends_at }
}
