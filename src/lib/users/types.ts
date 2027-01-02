import type { Locale } from '@/i18n/routing'
import type { AppRole } from '@/lib/auth/current-user'

export const roles = ['user', 'editor', 'admin'] as const satisfies AppRole[]

/** A person as admins see them. Weight, measurements and calories never leave the database for staff. */
export type UserRow = {
  id: string
  /** Null for somebody who signs in with Telegram only. */
  email: string | null
  display_name: string | null
  role: AppRole
  disabled: boolean
  joined: string
  last_sign_in: string | null
  workouts: number
  last_workout: string | null
  /** What Supabase calls the ways the person signs in. */
  ways: string[]
}

export type UserDetails = {
  id: string
  /** Null for somebody who signs in with Telegram only. */
  email: string | null
  displayName: string | null
  role: AppRole
  disabled: boolean
  ways: string[]
  joined: string
  lastSignIn: string | null
  workouts: number
  language: Locale
  goal: string | null
  level: string | null
  daysPerWeek: number | null
  focusAreas: string[]
  equipment: string[]
  /** The newest hundred. */
  history: { title: string; localDate: string; durationSeconds: number }[]
}
