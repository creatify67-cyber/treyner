import type { Locale } from '@/i18n/routing'
import type { ContentStatus } from '@/lib/exercises/types'
import type { WorkoutText } from '@/lib/workouts/types'
import type { AnnouncementState } from './state'

export const audiences = ['everyone', 'members', 'guests'] as const
export type Audience = (typeof audiences)[number]
export const MAX_ANNOUNCEMENT = 500

export type AdminAnnouncement = {
  id: string
  audience: Audience
  starts_at: string
  ends_at: string | null
  status: ContentStatus
  /** Worked out when it was read. */
  state: AnnouncementState
  updated_at: string
  translations: Partial<Record<Locale, WorkoutText>>
}
export type AnnouncementRow = Omit<AdminAnnouncement, 'translations' | 'updated_at'> & { title: string | null }

/** What people see: one that is current and meant for them. */
export type Announcement = { id: string; texts: Partial<Record<Locale, { title: string; body: string | null }>> }
