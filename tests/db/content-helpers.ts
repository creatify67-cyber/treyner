import { one, type TestDb } from './setup'

const languages = ['uz', 'ru', 'en']
let count = 0

/** A published exercise with reviewed text in all three languages, added by an editor. */
export async function publishedExercise(t: TestDb, editor: string, tempo = { down: 2, hold: 1, up: 1 }) {
  const slug = `ex-${++count}-${crypto.randomUUID().slice(0, 8)}`
  return t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(
      db,
      `insert into exercises (slug, source, source_id, art_frames, tempo, equipment, primary_muscles)
       values ($1, 'repdb', $1, '{a.webp,b.webp}', $2, '{dumbbell}', '{chest}') returning id`,
      [slug, JSON.stringify(tempo)],
    )
    for (const language of languages) {
      await db.query(
        `insert into exercise_translations
           (exercise_id, language, name, cues, common_mistake, breathing_cue, review_status)
         values ($1, $2, 'Name', '{a,b,c}', 'Mistake', 'Breathe', 'reviewed')`,
        [id, language],
      )
    }
    await db.query("update exercises set status = 'published' where id = $1", [id])
    return id
  })
}

type Item = { exercise: string; reps?: number; seconds?: number; rest?: number }

/** A draft workout with the given items and, unless told otherwise, reviewed text in all three languages. */
export async function draftWorkout(t: TestDb, editor: string, items: Item[], reviewed = languages) {
  const slug = `w-${++count}-${crypto.randomUUID().slice(0, 8)}`
  return t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(
      db,
      "insert into workouts (slug, level, goal, body_area) values ($1, 'beginner', 'stay-fit', 'full-body') returning id",
      [slug],
    )
    for (const [position, item] of items.entries()) {
      await db.query(
        'insert into workout_items (workout_id, position, exercise_id, reps, seconds, rest_seconds) values ($1, $2, $3, $4, $5, $6)',
        [id, position, item.exercise, item.reps ?? null, item.seconds ?? null, item.rest ?? 15],
      )
    }
    for (const language of reviewed) {
      await db.query(
        "insert into workout_translations (workout_id, language, title, review_status) values ($1, $2, 'Title', 'reviewed')",
        [id, language],
      )
    }
    return id
  })
}
