import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import {
  hasSupabase, makeExercise, makePlan, makePublishedExercise, makeUser, makeWorkout, removeExercise, removePlan, removeUser, removeWorkout,
  signIn, type TestExercise, type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

const run = crypto.randomUUID().slice(0, 8)
const slug = `e2e-audit-${run}`
let admin: TestUser, editor: TestUser, draft: TestExercise, exercise: TestExercise
let asEditor: SupabaseClient

test.beforeAll(async () => {
  ;[admin, editor, draft, exercise] = await Promise.all([makeUser('admin'), makeUser('editor'), makeExercise(), makePublishedExercise()])
  const workout = await makeWorkout({ slug, titles: { uz: run, ru: run, en: run }, items: [{ exercise, seconds: 5 }] })
  const plan = await makePlan({ slug, title: run, days: [workout] })
  asEditor = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } })
  await asEditor.auth.signInWithPassword({ email: editor.email, password: editor.password })
  // Sixty days in one save: more than a page of entries.
  const { data: version } = await asEditor.from('plans').select('updated_at').eq('id', plan).single()
  const days = await asEditor.rpc('replace_plan_days', { plan, expected: version!.updated_at, days: Array.from({ length: 60 }, (_, index) => (index % 2 ? null : workout)) })
  if (days.error) throw days.error
  const changed = await asEditor.from('exercises').update({ category: 'cardio' }).eq('id', draft.id)
  if (changed.error) throw changed.error
})
test.afterAll(async () => {
  await Promise.all([removeUser(admin), removeUser(editor), removePlan(slug)])
  await removeWorkout(slug)
  await Promise.all([removeExercise(draft), removeExercise(exercise)])
})

test('the log says who changed what, from what to what, and leads to it', async ({ page }) => {
  await signIn(page, admin, '/en/admin/audit')
  await page.getByLabel('Who').fill(editor.email)
  await page.getByLabel('Table').selectOption('exercises')
  await page.getByRole('button', { name: 'Show', exact: true }).click()
  const entries = page.getByTestId('audit-entry')
  await expect(entries).toHaveCount(1)
  await expect(entries).toContainText(editor.email)
  await expect(entries).toContainText('Changed')
  await expect(entries).toContainText(/\w+ \d+, 2026, \d\d:\d\d/)
  const change = entries.getByTestId('audit-change')
  await expect(change).toHaveCount(1)
  await expect(change).toContainText('category')
  await expect(change).toContainText('strength')
  await expect(change).toContainText('cardio')
  await entries.getByRole('link', { name: draft.name }).click()
  await expect(page).toHaveURL(new RegExp(`/en/admin/exercises/${draft.id}$`))
})

test('filters work together and stay while turning pages', async ({ page }) => {
  await signIn(page, admin, `/en/admin/audit?who=${encodeURIComponent(editor.email)}`)
  const entries = page.getByTestId('audit-entry')
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await expect(entries).toHaveCount(50)
  await page.getByLabel('Table').selectOption('plan_days')
  await page.getByLabel('Action').selectOption('insert')
  await page.getByRole('button', { name: 'Show', exact: true }).click()
  // Day 1 was there before.
  await expect(page.getByTestId('audit-count')).toHaveText('59 entries')
  await page.getByRole('link', { name: 'Next' }).click()
  await expect(entries).toHaveCount(9)
  await expect(page.getByLabel('Who')).toHaveValue(editor.email)
  await expect(page.getByLabel('Table')).toHaveValue('plan_days')
})
