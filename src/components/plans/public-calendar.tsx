'use client'

import { useMemo } from 'react'
import type { PlanWorkout } from '@/lib/plans/workout-info'
import { PlanCalendar } from './plan-calendar'

/** The calendar of a public plan, before anyone has begun it. */
export function PublicCalendar({ days, workouts }: { days: (string | null)[]; workouts: PlanWorkout[] }) {
  const byId = useMemo(() => new Map(workouts.map((workout) => [workout.id, workout])), [workouts])
  return <PlanCalendar days={days} workouts={byId} />
}
