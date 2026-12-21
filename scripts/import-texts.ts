// Adds our own texts and the starter workouts to Supabase as drafts. Safe to run again: text a
// person changed or reviewed is kept, existing workouts are left alone, and nothing is published.
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { planDays } from '../src/lib/import/plan-days.ts'
import { planTempo, planTexts, type LaunchText, type TextRow } from '../src/lib/import/texts.ts'
import { loadImport } from './import-data.ts'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first')
}
const supabase = createClient(url, key, { auth: { persistSession: false } })
const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))

const languages = ['uz', 'ru', 'en'] as const
const texts: Record<string, Record<string, LaunchText>> = Object.fromEntries(
  languages.map((language) => [language, read(`launch-texts/${language}`)]),
)
const { items, launch } = loadImport()
const imported = Object.fromEntries(items.map((item) => [item.slug, item.en]))

function must<T>({ data, error }: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (error || data === null) throw new Error(`${what}: ${error?.message ?? 'nothing came back'}`)
  return data as NonNullable<T>
}

const exercises = must(
  await supabase
    .from('exercises')
    .select(
      `id, slug, status, tempo, updated_at, exercise_translations (
        language, name, instructions, cues, common_mistake, breathing_cue, phase_labels,
        review_status, reviewed_at, updated_at)`,
    )
    .in('slug', launch)
    .is('deleted_at', null),
  'Could not read exercises',
)

const rows = exercises.flatMap((exercise) =>
  exercise.exercise_translations.map(
    (row): TextRow => ({
      exerciseId: exercise.id,
      language: row.language,
      name: row.name,
      instructions: row.instructions,
      cues: row.cues,
      commonMistake: row.common_mistake,
      breathingCue: row.breathing_cue,
      phaseLabels: row.phase_labels,
      reviewStatus: row.review_status,
      reviewedAt: row.reviewed_at,
      updatedAt: row.updated_at,
    }),
  ),
)
const columns = (text: LaunchText) => ({
  name: text.name,
  instructions: text.instructions,
  cues: text.cues,
  common_mistake: text.commonMistake,
  breathing_cue: text.breathingCue,
  phase_labels: text.phaseLabels,
})

const plan = planTexts({ exercises, rows, imported, texts })
if (plan.add.length > 0) {
  const { error } = await supabase.from('exercise_translations').upsert(
    plan.add.map(({ exerciseId, language, text }) => ({ exercise_id: exerciseId, language, ...columns(text) })),
    { onConflict: 'exercise_id,language', ignoreDuplicates: true },
  )
  if (error) throw new Error(`Could not add texts: ${error.message}`)
}

/** Runs the jobs ten at a time. */
async function inParallel<T>(jobs: T[], run: (job: T) => Promise<void>) {
  const queue = jobs.values()
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      for (const job of queue) await run(job)
    }),
  )
}

await inParallel(plan.replace, async ({ exerciseId, language, updatedAt, text }) => {
  const { error } = await supabase
    .from('exercise_translations')
    .update(columns(text))
    .eq('exercise_id', exerciseId)
    .eq('language', language)
    .eq('review_status', 'draft')
    .eq('updated_at', updatedAt)
  if (error) throw new Error(`Could not replace text: ${error.message}`)
})
console.log(`Texts: ${plan.add.length} added, ${plan.replace.length} imported ones replaced, ${plan.kept} kept as they are`)

const speeds = planTempo(
  exercises.map(({ id, slug, status, tempo, updated_at }) => ({ id, slug, status, tempo, updatedAt: updated_at })),
  read('launch-tempo'),
)
await inParallel(speeds, async ({ id, tempo, updatedAt }) => {
  const { error } = await supabase.from('exercises').update({ tempo }).eq('id', id).eq('updated_at', updatedAt)
  if (error) throw new Error(`Could not set the speed: ${error.message}`)
})
console.log(`Speeds: ${speeds.length} set`)

type StarterWorkout = {
  slug: string
  level: string
  goal: string
  bodyArea: string
  texts: Record<(typeof languages)[number], { title: string; description: string }>
  rounds: number
  items: { exercise: string; reps?: number; seconds?: number; rest: number }[]
}
const starters: StarterWorkout[] = read('starter-workouts')
const present = new Set(
  must(
    await supabase.from('workouts').select('slug').in('slug', starters.map((workout) => workout.slug)),
    'Could not read workouts',
  ).map((workout) => workout.slug),
)
const idOf = new Map(exercises.map((exercise) => [exercise.slug, exercise.id]))

let added = 0
for (const workout of starters) {
  if (present.has(workout.slug)) continue
  const planned = Array.from({ length: workout.rounds }, () => workout.items)
    .flat()
    .map(({ exercise, reps, seconds, rest }, position) => {
      const exerciseId = idOf.get(exercise)
      if (!exerciseId) throw new Error(`${workout.slug} needs ${exercise}, which is not in the database`)
      return { position, exercise_id: exerciseId, reps: reps ?? null, seconds: seconds ?? null, rest_seconds: rest }
    })
  const { id } = must(
    await supabase
      .from('workouts')
      .insert({ slug: workout.slug, level: workout.level, goal: workout.goal, body_area: workout.bodyArea })
      .select('id')
      .single(),
    `Could not add ${workout.slug}`,
  )
  const [titles, steps] = await Promise.all([
    supabase
      .from('workout_translations')
      .insert(languages.map((language) => ({ workout_id: id, language, ...workout.texts[language] }))),
    supabase.from('workout_items').insert(planned.map((item) => ({ workout_id: id, ...item }))),
  ])
  const error = titles.error ?? steps.error
  if (error) {
    // Take back the half-made workout, so the next run can add it whole.
    await supabase.from('workouts').delete().eq('id', id)
    throw new Error(`Could not add ${workout.slug}: ${error.message}`)
  }
  added += 1
}
console.log(`Starter workouts: ${added} added, ${present.size} already there. Everything is a draft until reviewed.`)

type StarterPlan = {
  slug: string
  kind: string
  level: string
  featured: boolean
  week: (string | null)[]
  end: (string | null)[]
  texts: Record<(typeof languages)[number], { title: string; description: string }>
}
const starterPlans: StarterPlan[] = read('starter-plans')
const presentPlans = new Set(
  must(await supabase.from('plans').select('slug').in('slug', starterPlans.map((plan) => plan.slug)), 'Could not read plans').map((plan) => plan.slug),
)
const workoutIds = new Map(
  must(await supabase.from('workouts').select('id, slug').is('deleted_at', null), 'Could not read workouts').map((workout) => [workout.slug, workout.id]),
)

let addedPlans = 0
for (const plan of starterPlans) {
  if (presentPlans.has(plan.slug)) continue
  const days = planDays(plan).map((slug, index) => {
    if (slug !== null && !workoutIds.has(slug)) throw new Error(`${plan.slug} needs ${slug}, which is not in the database`)
    return { day: index + 1, workout_id: slug && workoutIds.get(slug) }
  })
  const { id } = must(
    await supabase
      .from('plans')
      .insert({ slug: plan.slug, kind: plan.kind, level: plan.level, featured: plan.featured })
      .select('id')
      .single(),
    `Could not add ${plan.slug}`,
  )
  const [titles, calendar] = await Promise.all([
    supabase.from('plan_translations').insert(languages.map((language) => ({ plan_id: id, language, ...plan.texts[language] }))),
    supabase.from('plan_days').insert(days.map((day) => ({ plan_id: id, ...day }))),
  ])
  const error = titles.error ?? calendar.error
  if (error) {
    // Take back the half-made plan, so the next run can add it whole.
    await supabase.from('plans').delete().eq('id', id)
    throw new Error(`Could not add ${plan.slug}: ${error.message}`)
  }
  addedPlans += 1
}
console.log(`Starter challenges: ${addedPlans} added, ${presentPlans.size} already there. They are drafts until reviewed.`)

type StarterLesson = {
  slug: string
  position: number
  exercise: string | null
  mainMuscles: string[]
  helperMuscles: string[]
  texts: Record<(typeof languages)[number], { title: string; body: string }>
}
const starterLessons: StarterLesson[] = read('starter-lessons')
const presentLessons = new Set(
  must(await supabase.from('lessons').select('slug').in('slug', starterLessons.map((lesson) => lesson.slug)), 'Could not read lessons').map(
    (lesson) => lesson.slug,
  ),
)

let addedLessons = 0
for (const lesson of starterLessons) {
  if (presentLessons.has(lesson.slug)) continue
  const exerciseId = lesson.exercise && idOf.get(lesson.exercise)
  if (lesson.exercise && !exerciseId) throw new Error(`${lesson.slug} needs ${lesson.exercise}, which is not in the database`)
  const { id } = must(
    await supabase
      .from('lessons')
      .insert({
        slug: lesson.slug,
        position: lesson.position,
        exercise_id: exerciseId,
        main_muscles: lesson.mainMuscles,
        helper_muscles: lesson.helperMuscles,
      })
      .select('id')
      .single(),
    `Could not add ${lesson.slug}`,
  )
  const { error } = await supabase
    .from('lesson_translations')
    .insert(languages.map((language) => ({ lesson_id: id, language, ...lesson.texts[language] })))
  if (error) {
    // Take back the half-made lesson, so the next run can add it whole.
    await supabase.from('lessons').delete().eq('id', id)
    throw new Error(`Could not add ${lesson.slug}: ${error.message}`)
  }
  addedLessons += 1
}
console.log(`Starter lessons: ${addedLessons} added, ${presentLessons.size} already there. They are drafts until reviewed.`)
