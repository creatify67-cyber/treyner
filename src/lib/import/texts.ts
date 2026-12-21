import type { Tempo } from '../exercises/types.ts'

/** Text we wrote ourselves for one exercise in one language. */
export type LaunchText = {
  name: string
  cues: string[]
  commonMistake: string
  breathingCue: string
  phaseLabels: string[]
  instructions: string[]
}

export type TextRow = {
  exerciseId: string
  language: string
  name: string
  instructions: string[]
  cues: string[]
  commonMistake: string | null
  breathingCue: string | null
  phaseLabels: string[]
  reviewStatus: 'draft' | 'reviewed'
  reviewedAt: string | null
  updatedAt: string
}

type ImportedText = { name: string; instructions: string[]; cues: string[] }
type Source = {
  exercises: { id: string; slug: string }[]
  rows: TextRow[]
  /** The English text each exercise got when it was first imported. */
  imported: Record<string, ImportedText>
  texts: Record<string, Record<string, LaunchText>>
}
export type TextPlan = {
  add: { exerciseId: string; language: string; text: LaunchText }[]
  /** `updatedAt` lets the write fail if someone saves in between. */
  replace: { exerciseId: string; language: string; updatedAt: string; text: LaunchText }[]
  kept: number
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** True while nobody has touched the row since the first import. */
const isUntouched = (row: TextRow, source: ImportedText | undefined) =>
  source !== undefined &&
  row.language === 'en' &&
  row.reviewStatus === 'draft' &&
  row.reviewedAt === null &&
  row.commonMistake === null &&
  row.breathingCue === null &&
  row.phaseLabels.length === 0 &&
  row.name === source.name &&
  same(row.instructions, source.instructions) &&
  same(row.cues, source.cues)

/** Fills gaps and replaces untouched imported text. Anything a person changed or reviewed stays. */
export function planTexts({ exercises, rows, imported, texts }: Source): TextPlan {
  const plan: TextPlan = { add: [], replace: [], kept: 0 }
  const rowOf = new Map(rows.map((row) => [`${row.exerciseId}:${row.language}`, row]))
  for (const [language, bySlug] of Object.entries(texts)) {
    for (const { id: exerciseId, slug } of exercises) {
      const text = bySlug[slug]
      if (!text) continue
      const row = rowOf.get(`${exerciseId}:${language}`)
      if (!row) plan.add.push({ exerciseId, language, text })
      else if (isUntouched(row, imported[slug])) {
        plan.replace.push({ exerciseId, language, updatedAt: row.updatedAt, text })
      } else plan.kept += 1
    }
  }
  return plan
}

const DEFAULT_TEMPO: Tempo = { down: 2, hold: 1, up: 1 }
const sameTempo = (a: Tempo, b: Tempo) => a.down === b.down && a.hold === b.hold && a.up === b.up

/** Drafts still at the default speed that should move faster or slower. */
export const planTempo = (
  exercises: { id: string; slug: string; status: string; updatedAt: string; tempo: Tempo }[],
  wanted: Record<string, Tempo>,
) =>
  exercises.flatMap(({ id, slug, status, updatedAt, tempo }) =>
    wanted[slug] && status === 'draft' && sameTempo(tempo, DEFAULT_TEMPO) ? [{ id, updatedAt, tempo: wanted[slug] }] : [],
  )
