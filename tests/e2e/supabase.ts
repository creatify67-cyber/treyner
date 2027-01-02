import type { Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { PRIVACY_VERSION } from '../../src/lib/privacy/policy'

// The keys come from `npm run test:e2e:local`, which starts from the copy of Supabase on this computer.
// .env.local is not read: it holds the live project, and tests make and remove people.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY

const isLocal = Boolean(url && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname))

/** True when the tests can use the copy on this computer. Never true for a project other people use. */
export const hasSupabase = Boolean(isLocal && key && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)

/** Tries again when the connection drops before an answer; an answer, good or bad, is passed on. */
const patientFetch: typeof fetch = async (...request) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(...request)
    } catch (error) {
      if (attempt === 4) throw error
      await new Promise((resolve) => setTimeout(resolve, 300 * attempt))
    }
  }
}

export const service = (): SupabaseClient =>
  createClient(url!, key!, { auth: { persistSession: false }, global: { fetch: patientFetch } })

export type TestUser = { id: string; email: string; password: string }

/** Somebody with an email and a password, who agreed to the privacy policy unless told otherwise. */
export async function makeUser(role: 'user' | 'editor' | 'admin', agreedTo: string | null = PRIVACY_VERSION): Promise<TestUser> {
  const email = `e2e-${crypto.randomUUID()}@example.com`
  const password = crypto.randomUUID()
  const db = service()
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  if (agreedTo) {
    const agreed = await db.from('consents').insert({ user_id: data.user.id, version: agreedTo })
    if (agreed.error) throw agreed.error
  }
  if (role !== 'user') {
    const changed = await db.from('user_roles').update({ role }).eq('user_id', data.user.id)
    if (changed.error) throw changed.error
  }
  return { id: data.user.id, email, password }
}

/** Removes only the account this run made. */
export async function removeUser(user?: TestUser) {
  if (user) await service().auth.admin.deleteUser(user.id)
}

export async function signIn(page: Page, user: TestUser, next = '/admin') {
  await page.goto(`/en/sign-in?next=${encodeURIComponent(next)}`)
  const button = page.getByRole('button', { name: 'Sign in' })
  await page.getByLabel('Email').fill(user.email)
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    await page.getByLabel('Password').fill(user.password)
    // The answer to this click, not a message left from the one before.
    const answer = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/sign-in'))
    await button.click()
    await answer
    // The form goes away, or can be used again.
    await Promise.race([page.waitForURL((url) => !url.pathname.endsWith('/sign-in')), button.waitFor()])
    if (!(await page.getByTestId('form-message').filter({ hasText: 'Too many attempts' }).isVisible())) return
    await myTurn((ms) => page.waitForTimeout(ms))
  }
}

/** After a burst, Supabase lets one computer sign in only about every two seconds. */
const myTurn = (wait: (ms: number) => Promise<void>) => wait(2_000 + Math.random() * 2_000)

/** Signed in with a password only, straight to the database's API, like somebody who skips our pages. */
export async function apiAs(user: TestUser): Promise<SupabaseClient> {
  const client = createClient(url!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
    global: { fetch: patientFetch },
  })
  for (let attempt = 1; ; attempt += 1) {
    const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
    if (!error) return client
    if (error.code !== 'over_request_rate_limit' || attempt === 10) throw error
    await myTurn((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  }
}

/**
 * Lets `networkidle` be waited for. `next start` allows Chrome to answer prefetches from its own cache,
 * and Playwright never sees those end; any route, even one nobody asks for, turns that cache off.
 */
export const withoutBrowserCache = (page: Page) => page.route('**/nobody-asks-for-this', (route) => route.abort())

export type TestExercise = { id: string; name: string }

/** A draft in the launch set with art and reviewed English, but no Uzbek or Russian. */
export async function makeExercise(): Promise<TestExercise> {
  const slug = `e2e-${crypto.randomUUID()}`
  const db = service()
  const { data, error } = await db
    .from('exercises')
    .insert({
      slug,
      source: 'treyner',
      level: 'beginner',
      category: 'strength',
      primary_muscles: ['chest'],
      art_source: 'treyner',
      art_frames: ['treyner/start.webp', 'treyner/end.webp'],
      for_launch: true,
    })
    .select('id')
    .single()
  if (error) throw error
  const text = await db.from('exercise_translations').insert({
    exercise_id: data.id,
    language: 'en',
    name: slug,
    cues: ['One', 'Two', 'Three'],
    common_mistake: 'Mistake',
    breathing_cue: 'Breathe',
    review_status: 'reviewed',
  })
  if (text.error) throw text.error
  return { id: data.id, name: slug }
}

/** Removes only the exercise this run made. Remove the workouts and the people who did it first. */
export async function removeExercise(exercise?: TestExercise) {
  if (!exercise) return
  const { error } = await service().from('exercises').delete().eq('id', exercise.id)
  // Said out loud: a published test exercise left behind is there for everybody.
  if (error) throw error
}

/** A published exercise with reviewed text in all three languages. Its name is the same in each. */
export async function makePublishedExercise(
  over: { tempo?: object; primary_muscles?: string[]; secondary_muscles?: string[]; equipment?: string[]; met?: number } = {},
): Promise<TestExercise & { slug: string }> {
  const exercise = await makeExercise()
  const db = service()
  // Saving review_status with the change keeps the English text reviewed.
  const english = await db
    .from('exercise_translations')
    .update({ phase_labels: ['Down', 'Hold', 'Up'], review_status: 'reviewed' })
    .eq('exercise_id', exercise.id)
    .eq('language', 'en')
  if (english.error) throw english.error
  for (const language of ['uz', 'ru']) {
    const text = await db.from('exercise_translations').insert({
      exercise_id: exercise.id,
      language,
      name: exercise.name,
      cues: ['One', 'Two', 'Three'],
      common_mistake: 'Mistake',
      breathing_cue: 'Breathe',
      phase_labels: ['Down', 'Hold', 'Up'],
      review_status: 'reviewed',
    })
    if (text.error) throw text.error
  }
  const published = await db.from('exercises').update({ status: 'published', ...over }).eq('id', exercise.id)
  if (published.error) throw published.error
  // makeExercise uses the same text for the address and the name.
  return { ...exercise, slug: exercise.name }
}

/** Removes only the workout this run made. Run it before removing the workout's exercises. */
export async function removeWorkout(slug?: string) {
  if (slug) await service().from('workouts').delete().eq('slug', slug)
}

type Item = { exercise: TestExercise; reps?: number; seconds?: number; rest?: number }

/** A workout with reviewed titles in all three languages; published unless told otherwise. */
export async function makeWorkout(options: {
  slug: string
  items: Item[]
  titles: { uz: string; ru: string; en: string }
  level?: string
  goal?: string
  body_area?: string
  publish?: boolean
}) {
  const db = service()
  const { data, error } = await db
    .from('workouts')
    .insert({
      slug: options.slug,
      level: options.level ?? 'beginner',
      goal: options.goal ?? 'stay-fit',
      body_area: options.body_area ?? 'full-body',
    })
    .select('id')
    .single()
  if (error) throw error
  const items = await db.from('workout_items').insert(
    options.items.map((item, position) => ({
      workout_id: data.id,
      position,
      exercise_id: item.exercise.id,
      reps: item.reps ?? null,
      seconds: item.reps ? null : (item.seconds ?? 30),
      rest_seconds: item.rest ?? 15,
    })),
  )
  if (items.error) throw items.error
  const texts = await db.from('workout_translations').insert(
    Object.entries(options.titles).map(([language, title]) => ({
      workout_id: data.id,
      language,
      title,
      review_status: 'reviewed',
    })),
  )
  if (texts.error) throw texts.error
  if (options.publish !== false) {
    const published = await db.from('workouts').update({ status: 'published' }).eq('id', data.id)
    if (published.error) throw published.error
  }
  return data.id as string
}

type Log = { id: string; localDate: string; durationSeconds: number; kcal: number }

/** Finished workouts put straight into an account, with the exercises done in each. */
export async function addLogs(user: TestUser, logs: Log[], exercises: { logId: string; exercise: TestExercise; skipped?: boolean }[] = []) {
  const db = service()
  const added = await db.from('workout_logs').insert(
    logs.map((log) => ({
      id: log.id,
      user_id: user.id,
      title: 'Dataset',
      started_at: `${log.localDate}T07:00:00Z`,
      local_date: log.localDate,
      duration_seconds: log.durationSeconds,
      kcal: log.kcal,
    })),
  )
  if (added.error) throw added.error
  const done = await db.from('exercise_logs').insert(
    exercises.map(({ logId, exercise, skipped = false }, position) => ({
      workout_log_id: logId,
      position,
      exercise_id: exercise.id,
      seconds_done: 30,
      skipped,
    })),
  )
  if (done.error) throw done.error
}

/** Removes only the plan this run made. Run it before removing the plan's workouts. */
export async function removePlan(slug?: string) {
  if (slug) await service().from('plans').delete().eq('slug', slug)
}

/** A public plan or challenge with reviewed texts; null is a rest day. */
export async function makePlan(options: { slug: string; title: string; days: (string | null)[]; kind?: string; featured?: boolean }) {
  const db = service()
  const { data, error } = await db
    .from('plans')
    .insert({ slug: options.slug, kind: options.kind ?? 'challenge', level: 'beginner', featured: options.featured ?? false })
    .select('id')
    .single()
  if (error) throw error
  const id = data.id as string
  const days = await db.from('plan_days').insert(options.days.map((workout_id, index) => ({ plan_id: id, day: index + 1, workout_id })))
  if (days.error) throw days.error
  const texts = await db.from('plan_translations').insert(
    ['uz', 'ru', 'en'].map((language) => ({ plan_id: id, language, title: options.title, description: 'Words about it', review_status: 'reviewed' })),
  )
  if (texts.error) throw texts.error
  const published = await db.from('plans').update({ status: 'published' }).eq('id', id)
  if (published.error) throw published.error
  return id
}
