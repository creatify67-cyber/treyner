import { expect, test } from '@playwright/test'
import {
  hasSupabase,
  makeExercise,
  makeUser,
  removeExercise,
  removeUser,
  signIn,
  type TestExercise,
  type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

let editor: TestUser
let exercise: TestExercise

test.beforeAll(async () => {
  editor = await makeUser('editor')
  exercise = await makeExercise()
})
test.afterAll(async () => {
  await removeExercise(exercise)
  await removeUser(editor)
})

test('editor filters missing Uzbek, fills it, marks it reviewed, and it leaves the list', async ({ page }) => {
  const missing = '/en/admin/translations?language=uz&state=missing'
  await signIn(page, editor, '/en/admin/translations')
  await page.getByLabel('Text status').selectOption('missing')
  await page.getByRole('button', { name: 'Show' }).click()
  await expect(page).toHaveURL(/state=missing/)

  const row = page.getByRole('link', { name: exercise.name })
  for (let n = 2; !(await row.isVisible()) && n < 40; n += 1) await page.goto(`${missing}&page=${n}`)
  await row.click()

  await expect(page.getByRole('tab', { name: 'Uzbek' })).toHaveAttribute('aria-selected', 'true')
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByText('English text: One')).toBeVisible()
  const reviewed = panel.getByRole('button', { name: 'Save as reviewed' })
  await expect(reviewed).toBeDisabled()
  await panel.getByLabel('Name', { exact: true }).fill('Sinov')
  for (const n of [1, 2, 3]) await panel.getByLabel(`Cue ${n}`).fill(`Koʻrsatma ${n}`)
  await panel.getByLabel('Common mistake').fill('Xato')
  await panel.getByLabel('Breathing').fill('Nafas')
  await reviewed.click()
  await expect(panel.getByTestId('save-message')).toHaveText('Saved.')

  await page.goto('/en/admin/translations?language=uz&state=reviewed')
  await expect(row).toBeVisible()
  await page.goto(missing)
  const pages = Math.ceil(Number(await page.getByTestId('exercise-count').getAttribute('data-count')) / 50)
  for (let n = 1; n <= pages; n += 1) {
    await page.goto(`${missing}&page=${n}`)
    await expect(row).toHaveCount(0)
  }
})
