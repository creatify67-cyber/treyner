import { expect, test } from '@playwright/test'
import { hasSupabase, makePublishedExercise, makeUser, makeWorkout, removeExercise, removeUser, removeWorkout, service, signIn, type TestExercise, type TestUser } from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

const slug = `e2e-sync-${crypto.randomUUID().slice(0, 8)}`
let squat: TestExercise
let user: TestUser
test.beforeAll(async () => {
  squat = await makePublishedExercise()
  await makeWorkout({ slug, titles: { uz: slug, ru: slug, en: slug }, items: [{ exercise: squat, reps: 5, rest: 0 }] })
  user = await makeUser('user')
})
test.afterAll(async () => {
  // The person first: their finished workout holds on to its exercises.
  await removeUser(user)
  await removeWorkout(slug)
  await removeExercise(squat)
})

test('a workout whose sending fails is sent again while the page stays open', async ({ page }) => {
  await signIn(page, user, `/en/workouts/${slug}/play`)
  const button = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled()
  // As when a phone says it is online before anything can be reached: once no connection, once an error.
  let tries = 0
  await page.route('**/play', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    tries += 1
    if (tries === 1) return route.abort('internetdisconnected')
    if (tries === 2) return route.fulfill({ status: 503, body: 'down' })
    return route.continue()
  })
  await button('Start')
  await button('Start now')
  await button('Got it')
  await button('Done')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this phone')
  await expect(page.getByTestId('save-status')).toContainText('Saved to your history', { timeout: 20_000 })
  const { data } = await service().from('workout_logs').select('id').eq('user_id', user.id)
  expect(data).toHaveLength(1)
  expect(tries).toBe(3)
})
