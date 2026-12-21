import type { Locale } from '@/i18n/routing'
import type { Level } from '@/lib/import/types'
import type { BodyArea, Goal } from '@/lib/workouts/types'

export const planKinds = ['plan', 'challenge'] as const
export type PlanKind = (typeof planKinds)[number]
export const MAX_DAYS = 90

/** What onboarding asks. No focus area means the whole body; no equipment means none at home. */
export type Answers = {
  goal: Goal
  level: Level
  daysPerWeek: number
  focusAreas: BodyArea[]
  equipment: string[]
}
export type SavedAnswers = Answers & { language: Locale; editedAt: string }
export type LocalAnswers = SavedAnswers & { owner: string; synced: boolean }

/** A plan or challenge someone follows, as it was when they began. The id is made on the phone. */
export type UserPlan = {
  id: string
  kind: PlanKind
  /** The public plan it came from; null for one made from the person's answers. */
  planId: string | null
  titles: Partial<Record<Locale, string>>
  startDate: string
  /** A workout id for each day, or null for rest. */
  days: (string | null)[]
  /** The last day followed, when stopped early. */
  endedOn: string | null
  editedAt: string
}
export type LocalPlan = UserPlan & { owner: string; synced: boolean }
