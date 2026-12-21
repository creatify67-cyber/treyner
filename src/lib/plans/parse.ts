import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { isId } from '@/lib/exercises/parse'
import { isDay, isMoment } from '@/lib/progress/days'
import { bodyAreas, goals, type BodyArea, type Goal } from '@/lib/workouts/types'
import { MAX_DAYS, planKinds, type PlanKind, type SavedAnswers, type UserPlan } from './types'

// The phone sends these, so nothing is taken on trust.

type Fields = Record<string, unknown>
const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)

export const MAX_PLANS = 50

const isTitles = (value: unknown): value is UserPlan['titles'] =>
  isRecord(value) &&
  Object.entries(value).every(([language, title]) => hasLocale(routing.locales, language) && typeof title === 'string' && title.length <= 120)

function parseUserPlan(value: unknown): UserPlan | null {
  if (!isRecord(value)) return null
  const { id, kind, planId, titles, startDate, days, endedOn, editedAt } = value
  if (
    !isId(id) ||
    !planKinds.includes(kind as PlanKind) ||
    !(planId === null || isId(planId)) ||
    !isTitles(titles) ||
    !isDay(startDate) ||
    !Array.isArray(days) ||
    days.length < 1 ||
    days.length > MAX_DAYS ||
    !days.every((day) => day === null || isId(day)) ||
    !(endedOn === null || isDay(endedOn)) ||
    !isMoment(editedAt)
  ) {
    return null
  }
  return { id, kind: kind as PlanKind, planId, titles, startDate, days, endedOn, editedAt }
}

/** Odd plans are left out; null means the whole message is odd. */
export function parseUserPlans(value: unknown): UserPlan[] | null {
  if (!Array.isArray(value) || value.length > MAX_PLANS) return null
  return value.map(parseUserPlan).filter((plan) => plan !== null)
}

const isEquipment = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value)

export function parseAnswers(value: unknown): SavedAnswers | null {
  if (!isRecord(value)) return null
  const { goal, level, daysPerWeek, focusAreas, equipment, language, editedAt } = value
  if (
    !goals.includes(goal as Goal) ||
    !(level === 'beginner' || level === 'intermediate' || level === 'advanced') ||
    !Number.isInteger(daysPerWeek) ||
    (daysPerWeek as number) < 1 ||
    (daysPerWeek as number) > 7 ||
    !Array.isArray(focusAreas) ||
    focusAreas.length > bodyAreas.length ||
    !focusAreas.every((area): area is BodyArea => bodyAreas.includes(area)) ||
    !Array.isArray(equipment) ||
    equipment.length > 20 ||
    !equipment.every(isEquipment) ||
    !hasLocale(routing.locales, language) ||
    !isMoment(editedAt)
  ) {
    return null
  }
  return { goal: goal as Goal, level, daysPerWeek: daysPerWeek as number, focusAreas, equipment, language, editedAt }
}
