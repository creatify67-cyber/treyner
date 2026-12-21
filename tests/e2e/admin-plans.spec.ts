import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase,
  makePublishedExercise,
  makeUser,
  makeWorkout,
  removeExercise,
  removePlan,
  removeUser,
  removeWorkout,
  service,
  signIn,
  type TestExercise,
  type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

const run = crypto.randomUUID().slice(0, 8)
const [slugA, slugB] = [`e2e-a-${run}`, `e2e-b-${run}`]
const [titleA, titleB] = [`Alpha ${run}`, `Beta ${run}`]
let editor: TestUser, regular: TestUser, exercise: TestExercise
let idA: string, idB: string
let slug: string

test.beforeAll(async () => {
  ;[editor, regular, exercise] = await Promise.all([makeUser('editor'), makeUser('user'), makePublishedExercise()])
  const items = [{ exercise, seconds: 5, rest: 0 }]
  ;[idA, idB] = await Promise.all([
    makeWorkout({ slug: slugA, titles: { uz: titleA, ru: titleA, en: titleA }, items }),
    makeWorkout({ slug: slugB, titles: { uz: titleB, ru: titleB, en: titleB }, items, publish: false }),
  ])
})
test.afterAll(async () => {
  await Promise.all([removeUser(editor), removeUser(regular)])
  await Promise.all([removeWorkout(slugA), removeWorkout(slugB)])
  await removeExercise(exercise)
})
test.beforeEach(() => {
  slug = `e2e-${crypto.randomUUID()}`
})
test.afterEach(() => removePlan(slug))

const panel = (page: Page) => page.getByRole('tabpanel')
const open = (page: Page, tab: string) => page.getByRole('tab', { name: tab, exact: true }).click()
const day = (page: Page, number: number) => panel(page).getByRole('combobox', { name: `Day ${number}`, exact: true })
const save = async (page: Page, button = 'Save') => {
  await panel(page).getByRole('button', { name: button, exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
}
const storedDays = async () =>
  (await service().from('plans').select('plan_days (day, workout_id)').eq('slug', slug).order('day', { referencedTable: 'plan_days' }).single()).data!
    .plan_days.map((row) => row.workout_id as string | null)

async function createChallenge(page: Page) {
  await signIn(page, editor, '/en/admin/plans')
  await page.getByRole('link', { name: 'New plan or challenge' }).click()
  await page.getByLabel('Address').fill(slug)
  await page.getByLabel('Kind').selectOption('challenge')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(slug)
}

test('an editor builds a 30-day challenge from its first week and publishes it', async ({ page }) => {
  await createChallenge(page)
  await expect(panel(page).getByLabel('Number of days')).toHaveValue('30')
  for (const number of [1, 2, 4]) await day(page, number).selectOption({ label: titleA })
  await panel(page).getByRole('button', { name: 'Copy days 1–7 to the rest' }).click()
  await expect(day(page, 29)).toHaveValue(idA)
  await expect(day(page, 30)).toHaveValue(idA)
  await expect(day(page, 24)).toHaveValue('')
  await expect(panel(page).getByText('14 workouts, 16 rest days')).toBeVisible()
  await save(page)
  const week = [idA, idA, null, idA, null, null, null]
  expect(await storedDays()).toEqual(Array.from({ length: 30 }, (_, index) => week[index % 7]))
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()

  for (const [tab, title] of [['Uzbek', '30 kun'], ['Russian', '30 дней'], ['English', '30 days']]) {
    await open(page, tab)
    await panel(page).getByLabel('Title').fill(title)
    await save(page, 'Save as reviewed')
    // The tests have no key for the AI, so nothing offers a draft from it.
    await expect(panel(page).getByRole('button', { name: /AI/ })).toHaveCount(0)
  }
  await open(page, 'Details')
  await panel(page).getByLabel('Featured').check()
  await save(page)
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByTestId('plan-status').filter({ visible: true })).toHaveText('Published')

  const visitor = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } })
  const { data } = await visitor.from('plans').select('kind, featured, plan_translations (title)').eq('slug', slug).single()
  expect(data).toMatchObject({ kind: 'challenge', featured: true })
  expect(data!.plan_translations).toHaveLength(3)
})

test('fewer days drop the end and keep the rest; more days bring them back until saved', async ({ page }) => {
  await createChallenge(page)
  for (const number of [1, 9]) await day(page, number).selectOption({ label: titleA })
  await panel(page).getByLabel('Number of days').fill('8')
  await expect(day(page, 9)).toHaveCount(0)
  await panel(page).getByLabel('Number of days').fill('9')
  await expect(day(page, 9)).toHaveValue(idA)
  await panel(page).getByLabel('Number of days').fill('8')
  await save(page)
  expect(await storedDays()).toEqual([idA, ...Array(7).fill(null)])
})

test('a draft workout is marked and holds publishing back', async ({ page }) => {
  await createChallenge(page)
  await day(page, 1).selectOption({ label: `${titleB} (Draft)` })
  await save(page)
  expect((await storedDays())[0]).toBe(idB)
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await expect(page.getByText('Publishing needs at least one workout, every workout published')).toBeVisible()
})

test('a second editor does not overwrite the first', async ({ page, context }) => {
  await createChallenge(page)
  const other = await context.newPage()
  await other.goto(page.url())
  await day(page, 1).selectOption({ label: titleA })
  await save(page)
  await day(other, 2).selectOption({ label: titleA })
  await panel(other).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(other).getByTestId('save-message')).toContainText('Someone saved this after you opened it.')
  expect((await storedDays()).slice(0, 2)).toEqual([idA, null])
})

test('a normal user gets "not found"', async ({ page }) => {
  await signIn(page, regular, '/en/admin/plans')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})
