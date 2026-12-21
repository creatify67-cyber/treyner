import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase,
  makePublishedExercise,
  makeUser,
  makeWorkout,
  removeExercise,
  removeUser,
  removeWorkout,
  service,
  signIn,
  type TestExercise,
  type TestUser,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

// MET 6 for a minute: 7 kcal at 70 kg, 10 kcal at 100 kg.
const slug = `e2e-kcal-${crypto.randomUUID().slice(0, 8)}`
let row: TestExercise
let user: TestUser

test.beforeAll(async () => {
  ;[row, user] = await Promise.all([makePublishedExercise({ met: 6 }), makeUser('user')])
  await makeWorkout({ slug, titles: { uz: slug, ru: slug, en: slug }, items: [{ exercise: row, seconds: 60, rest: 0 }] })
})
test.afterAll(async () => {
  await removeUser(user)
  await removeWorkout(slug)
  await removeExercise(row)
})

/** Plays the open workout to its end. */
async function finish(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true })
  await expect(button('Start')).toBeEnabled()
  await button('Start').click()
  await page.clock.runFor(5_500)
  const learn = button('Got it')
  if (await learn.isVisible()) await learn.click()
  await page.clock.runFor(61_000)
  await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
}

test('calories are for the weight a person recorded, and say so', async ({ page }) => {
  await page.clock.install()
  // Nothing recorded yet: 70 kg, and a way to change that.
  await page.goto(`/en/workouts/${slug}/play`)
  await finish(page)
  await expect(page.getByTestId('total-kcal')).toHaveText('7 kcal')
  await expect(page.getByText('Calories are estimated for a body of 70 kg.')).toBeVisible()
  await page.getByRole('link', { name: 'Enter your weight' }).click()

  // A guest's weight, only on this phone.
  await page.getByLabel('Weight, kg').fill('100')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
  await page.goto(`/en/workouts/${slug}/play`)
  await finish(page)
  await expect(page.getByTestId('total-kcal')).toHaveText('10 kcal')
  await expect(page.getByText('Calories are estimated for a body of 100 kg.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Enter your weight' })).toHaveCount(0)
})

test("an account's weight counts on a phone that never saw it", async ({ page }) => {
  const added = await service().from('body_metrics').insert([
    { user_id: user.id, date: '2026-01-02', waist_cm: 90, edited_at: '2026-01-02T08:00:00Z' },
    { user_id: user.id, date: '2026-01-01', weight_kg: 100, edited_at: '2026-01-01T08:00:00Z' },
  ])
  if (added.error) throw added.error
  await page.clock.install()
  await signIn(page, user, `/en/workouts/${slug}/play`)
  await finish(page)
  await expect(page.getByTestId('total-kcal')).toHaveText('10 kcal')
  await expect
    .poll(async () => (await service().from('workout_logs').select('kcal').eq('user_id', user.id)).data)
    .toEqual([{ kcal: 10 }])
})
