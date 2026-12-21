import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase,
  makeExercise,
  makeUser,
  removeExercise,
  removeUser,
  service,
  signIn,
  type TestExercise,
  type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

let admin: TestUser
let exercise: TestExercise

test.beforeAll(async () => {
  admin = await makeUser('admin')
})
test.afterAll(() => removeUser(admin))
test.beforeEach(async () => {
  exercise = await makeExercise()
})
test.afterEach(() => removeExercise(exercise))

/** Hidden tabs stay in the page, so fields are always looked up in the open one. */
const panel = (page: Page) => page.getByRole('tabpanel')
const message = (page: Page) => panel(page).getByTestId('save-message')
const status = (page: Page) => page.getByTestId('exercise-status')
const open = (page: Page, tab: string) => page.getByRole('tab', { name: tab }).click()

async function fillText(page: Page, name: string) {
  await panel(page).getByLabel('Name', { exact: true }).fill(name)
  for (const n of [1, 2, 3]) await panel(page).getByLabel(`Cue ${n}`).fill(`${name} ${n}`)
  await panel(page).getByLabel('Common mistake').fill(`${name} mistake`)
  await panel(page).getByLabel('Breathing').fill(`${name} breathing`)
}

test('admin sees 800+ exercises, edits an Uzbek name, reloads and still sees it', async ({ page }) => {
  await signIn(page, admin, '/en/admin/exercises')
  const count = page.getByTestId('exercise-count')
  expect(Number(await count.getAttribute('data-count'))).toBeGreaterThan(800)
  await expect(page.getByRole('row')).toHaveCount(51)

  await page.getByLabel('Search by name').fill(exercise.name)
  await page.getByRole('button', { name: 'Show' }).click()
  await expect(count).toHaveAttribute('data-count', '1')
  await page.getByRole('link', { name: exercise.name }).click()

  await open(page, 'Uzbek')
  await panel(page).getByLabel('Name', { exact: true }).fill('Qoʻl sinovi')
  await panel(page).getByRole('button', { name: 'Save draft' }).click()
  await expect(message(page)).toHaveText('Saved.')

  await page.reload()
  await open(page, 'Uzbek')
  await expect(panel(page).getByLabel('Name', { exact: true })).toHaveValue('Qoʻl sinovi')

  // Typed with an ordinary apostrophe, as most keyboards have it.
  await page.goto(`/uz/admin/exercises?q=${encodeURIComponent("qo'l sinovi")}`)
  await expect(page.getByText('Qoʻl sinovi').first()).toBeVisible()
})

test('the list does not load every exercise in the background', async ({ page }) => {
  const loads: string[] = []
  page.on('request', (request) => {
    if (/\/admin\/exercises\/[0-9a-f-]{36}/.test(request.url())) loads.push(request.url())
  })
  await signIn(page, admin, '/en/admin/exercises')
  await expect(page.getByRole('row')).toHaveCount(51)
  await page.mouse.wheel(0, 4000)
  await page.waitForTimeout(1500)
  expect(loads).toEqual([])
})

test('a save after someone else saved is refused and keeps what was typed', async ({ page }) => {
  await signIn(page, admin, `/en/admin/exercises/${exercise.id}?tab=en`)
  await panel(page).getByLabel('Name', { exact: true }).fill('My version')
  await service()
    .from('exercise_translations')
    .update({ name: 'Their version', review_status: 'reviewed' })
    .eq('exercise_id', exercise.id)
  await panel(page).getByRole('button', { name: 'Save draft' }).click()
  await expect(message(page)).toContainText('Someone saved this after you opened it')
  await expect(panel(page).getByLabel('Name', { exact: true })).toHaveValue('My version')
  const { data } = await service().from('exercise_translations').select('name').eq('exercise_id', exercise.id).single()
  expect(data?.name).toBe('Their version')
})

test('only a complete exercise can be published, and a draft text takes it offline', async ({ page }) => {
  await signIn(page, admin, `/en/admin/exercises/${exercise.id}`)
  const publish = page.getByRole('button', { name: 'Publish', exact: true })
  await expect(status(page)).toHaveText('Draft')
  await expect(publish).toBeDisabled()

  for (const language of ['Uzbek', 'Russian']) {
    await open(page, language)
    await fillText(page, language)
    await panel(page).getByRole('button', { name: 'Save as reviewed' }).click()
    await expect(message(page)).toHaveText('Saved.')
  }
  await publish.click()
  await expect(status(page)).toHaveText('Published')

  await panel(page).getByLabel('Breathing').fill('')
  await expect(panel(page).getByText('Saving a draft takes it offline.')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Save draft' }).click()
  await expect(message(page)).toHaveText('Saved.')
  await expect(status(page)).toHaveText('Draft')
})

test('details, muscles and tempo are saved together and survive a reload', async ({ page }) => {
  await signIn(page, admin, `/en/admin/exercises/${exercise.id}`)
  await panel(page).getByLabel('Level').selectOption('advanced')
  await panel(page).getByLabel('MET (activity value)').fill('6.5')
  await open(page, 'Muscles')
  const main = panel(page).getByRole('group', { name: 'Main muscles' })
  const helper = panel(page).getByRole('group', { name: 'Helper muscles' })
  await helper.getByText('Chest', { exact: true }).click()
  await expect(main.getByLabel('Chest')).not.toBeChecked()
  await main.getByText('Triceps', { exact: true }).click()
  await open(page, 'Art')
  await panel(page).getByLabel('Hold (s)').fill('2.5')
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(message(page)).toHaveText('Saved.')

  await page.reload()
  await expect(panel(page).getByLabel('Level')).toHaveValue('advanced')
  await expect(panel(page).getByLabel('MET (activity value)')).toHaveValue('6.5')
  await open(page, 'Muscles')
  await expect(main.getByLabel('Triceps')).toBeChecked()
  await expect(helper.getByLabel('Chest')).toBeChecked()
  await open(page, 'Art')
  await expect(panel(page).getByLabel('Hold (s)')).toHaveValue('2.5')
})
