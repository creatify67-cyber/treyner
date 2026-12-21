import type { AdminAnnouncement } from './types'

export type AnnouncementState = 'draft' | 'scheduled' | 'showing' | 'over'

/** Whether people see it at this moment, by the same rule as private.is_current() in the database. */
export function announcementState(row: Pick<AdminAnnouncement, 'status' | 'starts_at' | 'ends_at'>, now: number): AnnouncementState {
  if (row.status !== 'published') return 'draft'
  if (Date.parse(row.starts_at) > now) return 'scheduled'
  return row.ends_at !== null && Date.parse(row.ends_at) <= now ? 'over' : 'showing'
}
