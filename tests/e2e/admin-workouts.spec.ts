import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase,
  makeExercise,
  makePublishedExercise,
  makeUser,
  removeExercise,
  removeUser,
  removeWorkout,
  signIn,
  type TestExercise,
  type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

let editor: TestUser
let exercises: TestExercise[] = []
let slug: string

test.beforeAll(async () => {
  editor = await makeUser('editor')
})
test.afterAll(() => removeUser(editor))
test.beforeEach(() => {
  slug = `e2e-${crypto.randomUUID()}`
})
test.afterEach(async () => {
  await removeWorkout(slug)
  await Promise.all(exercises.map((exercise) => removeExercise(exercise)))
  exercises = []
})

const panel = (page: Page) => page.getByRole('tabpanel')
const open = (page: Page, tab: string) => page.getByRole('tab', { name: tab, exact: true }).click()

async function createWorkout(page: Page) {
  await signIn(page, editor, '/en/admin/workouts')
  await page.getByRole('link', { name: 'New workout' }).click()
  await page.getByLabel('Address').fill(slug)
  await page.getByLabel('Level').selectOption('beginner')
  await page.getByLabel('Goal').selectOption('stay-fit')
  await page.getByLabel('Body area').selectOption('full-body')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(slug)
}

async function add(page: Page, exercise: TestExercise) {
  await panel(page).getByLabel('Find an exercise').fill(exercise.name)
  await panel(page).getByRole('button', { name: `Add: ${exercise.name}` }).click()
}

const rows = (page: Page) => panel(page).getByTestId('workout-item')

test('editor builds a workout from search results, reorders it, publishes it, and a visitor sees it', async ({ page }) => {
  const [first, second] = (exercises = [await makePublishedExercise(), await makePublishedExercise()])
  await createWorkout(page)

  await open(page, 'Exercises')
  await add(page, first)
  await add(page, second)
  await panel(page).getByLabel(`Count by: ${second.name}`).selectOption('reps')
  await panel(page).getByLabel(`How many: ${second.name}`).fill('12')
  await panel(page).getByLabel(`How many: ${first.name}`).fill('40')
  await panel(page).getByLabel(`Rest (s): ${first.name}`).fill('20')
  await panel(page).getByRole('button', { name: `Move up: ${second.name}` }).click()
  await expect(rows(page).first()).toContainText(second.name)
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')

  for (const [tab, title] of [['Uzbek', 'Ertalabki mashq'], ['Russian', 'Утренняя'], ['English', 'Morning']]) {
    await open(page, tab)
    await panel(page).getByLabel('Title').fill(title)
    await panel(page).getByRole('button', { name: 'Save as reviewed' }).click()
    await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
  }
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByTestId('workout-status').filter({ visible: true })).toHaveText('Published')

  await page.reload()
  await open(page, 'Exercises')
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText(second.name)
  await expect(panel(page).getByLabel(`How many: ${second.name}`)).toHaveValue('12')
  await expect(panel(page).getByLabel(`How many: ${first.name}`)).toHaveValue('40')

  const visitor = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  })
  const { data } = await visitor.from('workout_catalog').select('exercise_count, title_en').eq('slug', slug).single()
  expect(data).toEqual({ exercise_count: 2, title_en: 'Morning' })
})

test('a workout with a draft exercise cannot be published, and says why', async ({ page }) => {
  const draft = await makeExercise()
  exercises = [draft]
  await createWorkout(page)
  await open(page, 'Exercises')
  await add(page, draft)
  await expect(rows(page).first()).toContainText('Draft')
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await expect(page.getByText('Publishing needs at least one exercise, every exercise published')).toBeVisible()
})

test('two workouts cannot share an address', async ({ page }) => {
  await createWorkout(page)
  await page.goto('/en/admin/workouts/new')
  await page.getByLabel('Address').fill(slug)
  await page.getByLabel('Level').selectOption('beginner')
  await page.getByLabel('Goal').selectOption('stay-fit')
  await page.getByLabel('Body area').selectOption('core')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Another workout already uses this address.')
})
