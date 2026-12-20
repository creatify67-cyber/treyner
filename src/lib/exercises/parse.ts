import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { muscles, type Level, type Muscle } from '@/lib/import/types'
import type { ExerciseInput, Tempo, TranslationInput } from './types'

// Server Actions can be called by anyone with any data, so nothing is taken on trust.

type Fields = Record<string, unknown>

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max
const isTextList = (value: unknown, maxItems: number, max: number): value is string[] =>
  Array.isArray(value) && value.length <= maxItems && value.every((item) => isText(item, max))
const isNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max
const isMuscleList = (value: unknown): value is Muscle[] =>
  Array.isArray(value) && value.every((item) => muscles.includes(item))
const isLevel = (value: unknown): value is Level =>
  value === 'beginner' || value === 'intermediate' || value === 'advanced'

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)

function parseTempo(value: unknown): Tempo | null {
  if (!isRecord(value)) return null
  const { down, hold, up } = value
  return isNumber(down, 0.5, 30) && isNumber(hold, 0, 30) && isNumber(up, 0.5, 30) ? { down, hold, up } : null
}

export function parseExercise(value: unknown): ExerciseInput | null {
  if (!isRecord(value)) return null
  const { id, level, category, equipment, primaryMuscles, secondaryMuscles, met, artFrames, forLaunch } = value
  const tempo = parseTempo(value.tempo)
  if (
    !isId(id) ||
    !isLevel(level) ||
    !isText(category, 40) ||
    !category ||
    !isTextList(equipment, 10, 60) ||
    !isMuscleList(primaryMuscles) ||
    !isMuscleList(secondaryMuscles) ||
    secondaryMuscles.some((muscle) => primaryMuscles.includes(muscle)) ||
    !(met === null || isNumber(met, 0.5, 25)) ||
    !isTextList(artFrames, 5, 200) ||
    !tempo ||
    typeof forLaunch !== 'boolean'
  ) {
    return null
  }
  return { id, level, category, equipment, primaryMuscles, secondaryMuscles, met, artFrames, tempo, forLaunch }
}

export function parseTranslation(value: unknown): TranslationInput | null {
  if (!isRecord(value)) return null
  const { exerciseId, language, name, instructions, cues, commonMistake, breathingCue, phaseLabels, reviewed } = value
  if (
    !isId(exerciseId) ||
    !hasLocale(routing.locales, language) ||
    !isText(name, 200) ||
    !name.trim() ||
    !isTextList(instructions, 20, 500) ||
    !isTextList(cues, 3, 200) ||
    !isTextList(phaseLabels, 3, 40) ||
    !(commonMistake === null || isText(commonMistake, 300)) ||
    !(breathingCue === null || isText(breathingCue, 300)) ||
    typeof reviewed !== 'boolean'
  ) {
    return null
  }
  const trimmed = (items: string[]) => items.map((item) => item.trim())
  const labels = trimmed(phaseLabels)
  return {
    exerciseId,
    language,
    name: name.trim(),
    instructions: trimmed(instructions).filter(Boolean),
    cues: trimmed(cues),
    commonMistake: commonMistake?.trim() || null,
    breathingCue: breathingCue?.trim() || null,
    phaseLabels: labels.some(Boolean) ? labels : [],
    reviewed,
  }
}
