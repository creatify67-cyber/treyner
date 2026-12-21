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
  withoutBrowserCache,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

const slug = `e2e-log-${crypto.randomUUID().slice(0, 8)}`
const title = `Quick ${slug}`
let plank: TestExercise
let first: TestUser
let second: TestUser

test.beforeAll(async () => {
  ;[plank, first, second] = await Promise.all([makePublishedExercise({ met: 6 }), makeUser('user'), makeUser('user')])
  await makeWorkout({ slug, titles: { uz: title, ru: title, en: title }, items: [{ exercise: plank, seconds: 5, rest: 0 }] })
})
test.afterAll(async () => {
  // Accounts first: their logs point at the exercise.
  await Promise.all([removeUser(first), removeUser(second)])
  await removeWorkout(slug)
  await removeExercise(plank)
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const status = (page: Page) => page.getByTestId('save-status')
const entry = (page: Page) => page.getByRole('listitem').filter({ hasText: title })
const saved = async (user: TestUser) =>
  (await service().from('workout_logs').select('id', { count: 'exact', head: true }).eq('user_id', user.id)).count

/** Plays the workout to its end. `beforeEnd` runs while the last seconds are left. */
async function finish(page: Page, beforeEnd?: () => Promise<void>) {
  await expect(button(page, 'Start')).toBeEnabled()
  await button(page, 'Start').click()
  await page.clock.runFor(5_500)
  await button(page, 'Got it').click()
  await beforeEnd?.()
  await page.clock.runFor(6_000)
  await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
}

test('a user finishes a workout and it shows in history, also after a reload', async ({ page }) => {
  await page.clock.install()
  await signIn(page, first, `/en/workouts/${slug}/play`)
  await finish(page)
  await expect(status(page)).toContainText('Saved to your history.')
  await page.getByRole('link', { name: 'See your history' }).click()
  await expect(entry(page)).toBeVisible()
  await expect(entry(page)).toContainText('0:10')
  await expect(entry(page).getByText('Waiting to sync')).toHaveCount(0)
  await page.reload()
  await expect(entry(page)).toBeVisible()
  expect(await saved(first)).toBe(1)
})

test('a workout finished offline waits on the phone, then reaches the account when back online', async ({ page, context }) => {
  await page.clock.install()
  await signIn(page, second, `/en/workouts/${slug}/play`)
  await finish(page, () => context.setOffline(true))
  await expect(status(page)).toContainText('Saved on this phone. It will be sent to your account when you are online.')

  // Back online, but the account cannot be reached yet: history shows it as waiting.
  await page.route('**/*', (route) => (route.request().headers()['next-action'] ? route.abort() : route.continue()))
  await context.setOffline(false)
  await page.goto('/en/history')
  await expect(entry(page).getByText('Waiting to sync')).toBeVisible()
  expect(await saved(second)).toBe(0)

  await page.unroute('**/*')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(entry(page).getByText('Waiting to sync')).toHaveCount(0)
  await expect(entry(page)).toBeVisible()
  expect(await saved(second)).toBe(1)
})

test("a guest's workout moves into the account that signs in, once, and never into another one", async ({ page, context }) => {
  await withoutBrowserCache(page)
  await page.clock.install()
  await page.goto(`/en/workouts/${slug}/play`)
  await finish(page)
  await expect(status(page)).toContainText('Create an account and your results move into it.')
  await page.goto('/en/history')
  await expect(entry(page)).toBeVisible()
  await expect(page.getByText('These workouts are only on this phone.')).toBeVisible()

  await signIn(page, first, '/en/history')
  await expect(entry(page)).toHaveCount(2)
  await expect(entry(page).getByText('Waiting to sync')).toHaveCount(0)
  await page.reload()
  await expect(entry(page)).toHaveCount(2)
  expect(await saved(first)).toBe(2)

  // Someone else on the same phone sees nothing of it and uploads nothing.
  await context.clearCookies()
  await signIn(page, second, '/en/history')
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(entry(page)).toHaveCount(1)
  expect(await saved(second)).toBe(1)
})

test("a page left open by one account never saves into the account signed in from another tab", async ({ page, context }) => {
  await page.clock.install()
  await signIn(page, first, `/en/workouts/${slug}/play`)
  const [mine, theirs] = [await saved(first), await saved(second)]
  await finish(page, async () => {
    await context.clearCookies()
    const other = await context.newPage()
    await signIn(other, second, '/en/history')
    await expect(other.getByRole('heading', { name: 'History' })).toBeVisible()
    await other.close()
  })
  await expect(status(page)).toContainText('Saved on this phone.')

  await context.clearCookies()
  await signIn(page, first, '/en/history')
  await expect.poll(() => saved(first)).toBe((mine ?? 0) + 1)
  expect(await saved(second)).toBe(theirs)
})
