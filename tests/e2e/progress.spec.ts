import { expect, test, type Page } from '@playwright/test'
import { localDate } from '@/lib/player/local-date'
import { addDays, daysBetween } from '@/lib/progress/days'
import { dataset, datasetToday } from '../progress-dataset'
import {
  addLogs,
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

const today = localDate(new Date())
/** The dataset with its "today" moved to the real one, so its hand-computed answers still hold. */
const shifted = dataset.map((log) => ({ ...log, id: crypto.randomUUID(), localDate: addDays(today, -daysBetween(log.localDate, datasetToday)) }))
const logOn = (daysAgo: number) => shifted.find((log) => log.localDate === addDays(today, -daysAgo))!.id
const tooOld = { id: crypto.randomUUID(), localDate: addDays(today, -7), durationSeconds: 60, kcal: 0 }

const slug = `e2e-progress-${crypto.randomUUID().slice(0, 8)}`
let regular: TestUser, newcomer: TestUser
let press: TestExercise, squat: TestExercise, raise: TestExercise

test.beforeAll(async () => {
  ;[regular, newcomer, press, squat, raise] = await Promise.all([
    makeUser('user'),
    makeUser('user'),
    makePublishedExercise({ primary_muscles: ['chest'], secondary_muscles: ['triceps'] }),
    makePublishedExercise({ primary_muscles: ['quads'] }),
    makePublishedExercise({ primary_muscles: ['calves'] }),
  ])
  await addLogs(regular, shifted, [
    { logId: logOn(1), exercise: press },
    { logId: logOn(2), exercise: press },
    { logId: logOn(3), exercise: squat },
    { logId: logOn(3), exercise: raise, skipped: true },
  ])
  // An exercise someone trained can go back to draft; it still counts for them.
  const draft = await service().from('exercises').update({ status: 'draft' }).eq('id', squat.id)
  if (draft.error) throw draft.error
  await makeWorkout({ slug, titles: { uz: slug, ru: slug, en: slug }, items: [{ exercise: press, seconds: 5, rest: 0 }] })
})
test.afterAll(async () => {
  await Promise.all([removeUser(regular), removeUser(newcomer)])
  await removeWorkout(slug)
  await Promise.all([press, squat, raise].map(removeExercise))
})

const value = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true })
const muscles = (page: Page) => page.getByRole('list', { name: 'Muscles, last 7 days' }).getByRole('listitem')

test('the numbers match the logs in the dataset', async ({ page }) => {
  await signIn(page, regular, '/en/progress')
  await expect(value(page, 'current-streak')).toHaveText('3')
  await expect(value(page, 'longest-streak')).toHaveText('Longest: 5 days')
  await expect(value(page, 'workouts')).toHaveText('14')
  await expect(value(page, 'time')).toHaveText('4 h 40 min')
  await expect(value(page, 'calories')).toHaveText('1,401 kcal')
  await expect(value(page, 'active-days')).toHaveText('12 active days in the last year')

  // Muscles: the press twice (chest 1 each, triceps a half each), and the squat that is a draft now.
  await expect(muscles(page)).toHaveText([/Chest\s*2$/, /Quads\s*1$/, /Triceps\s*1$/])

  // A day with two workouts, chosen in the calendar and read in the list.
  const busy = shifted[4].localDate
  await page.locator(`[data-day="${busy}"]`).click()
  await expect(value(page, 'chosen-day')).toContainText('2 workouts, 29 min')
  await page.getByText('Show as a list').click()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(13)
})

test('the colours and the weekday names line up with what they stand for', async ({ page }) => {
  await signIn(page, regular, '/en/progress')
  await expect(muscles(page).first()).toBeVisible()
  // The chest scored 2: the second step, painted exactly as the legend shows it.
  const chest = page.locator('.muscle-heat path[data-region="chest-upper-left"]')
  await expect(chest).toHaveAttribute('data-level', '2')
  const paint = await chest.evaluate((path) => {
    const { fill, fillOpacity, opacity } = getComputedStyle(path)
    return { fill, fillOpacity, opacity }
  })
  expect(paint).toEqual({ fill: 'rgb(65, 144, 213)', fillOpacity: '1', opacity: '1' })

  const middle = async (locator: ReturnType<Page['locator']>) => {
    const box = (await locator.boundingBox())!
    return box.y + box.height / 2
  }
  const week = await page.locator('[data-day]').evaluateAll((cells) => cells.slice(0, 7).map((cell) => cell.getAttribute('data-day')))
  const sunday = await middle(page.locator(`[data-day="${week[6]}"]`))
  expect(Math.abs((await middle(page.getByText('Sun', { exact: true }))) - sunday)).toBeLessThan(2)
})

test('Uzbek dates and numbers are Uzbek, on Progress and in history', async ({ page }) => {
  await signIn(page, regular, '/en/progress')
  await expect(value(page, 'workouts')).toBeVisible()
  await page.context().clearCookies({ name: 'NEXT_LOCALE' })
  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: 'Natijalar' })).toBeVisible()
  await expect(value(page, 'calories')).toHaveText('1 401 kkal')
  await expect(value(page, 'chosen-day')).toHaveText(/^\d{1,2}-[a-z]+, \d{4}: mashgʻulot yoʻq$/)
  await expect(page.getByText('Dush', { exact: true })).toBeVisible()
  await page.goto('/history')
  await expect(page.getByRole('listitem').filter({ hasText: 'Dataset' }).first()).toContainText(/(shanba|juma), \d{1,2}-[a-z]+, \d{4}/)
})

test('the calendar works with the keyboard', async ({ page }) => {
  await signIn(page, regular, '/en/progress')
  const calendar = page.getByRole('group', { name: /Activity by day/ })
  await calendar.focus()
  // It starts at today, which has no workout yet; two went into yesterday.
  await calendar.press('End')
  await expect(value(page, 'chosen-day')).toContainText('no workout')
  await calendar.press('ArrowUp')
  await expect(value(page, 'chosen-day')).toContainText('2 workouts, 40 min')
  await calendar.press('ArrowLeft')
  await expect(value(page, 'chosen-day')).toContainText('no workout')
})

test("today is the phone's day: a day later the streak is over", async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${addDays(today, 1)}T10:00:00`))
  await signIn(page, regular, '/en/progress')
  await expect(value(page, 'current-streak')).toHaveText('0')
  await expect(value(page, 'longest-streak')).toHaveText('Longest: 5 days')
})

test('a workout from a week ago is not in the last 7 days', async ({ page }) => {
  await addLogs(newcomer, [tooOld], [{ logId: tooOld.id, exercise: raise }])
  await signIn(page, newcomer, '/en/progress')
  await expect(value(page, 'workouts')).toHaveText('1')
  await expect(page.getByText('Nothing trained in the last 7 days.')).toBeVisible()
  const removed = await service().from('workout_logs').delete().eq('id', tooOld.id)
  if (removed.error) throw removed.error
})

test("a guest's workout counts at once, and once only after signing in", async ({ page }) => {
  await page.goto('/en/progress')
  await expect(page.getByText('Nothing here yet.')).toBeVisible()
  // The calendar and the body map are there from the first day, only empty.
  await expect(page.getByRole('group', { name: /Activity by day/ })).toBeVisible()
  await expect(value(page, 'active-days')).toHaveText('0 active days in the last year')
  await expect(page.locator('.muscle-heat svg').first()).toBeVisible()

  await page.clock.install()
  await page.goto(`/en/workouts/${slug}/play`)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Start')).toBeEnabled()
  await button('Start').click()
  await page.clock.runFor(5_500)
  await button('Got it').click()
  await page.clock.runFor(6_000)
  await expect(page.getByTestId('save-status')).toContainText('Saved on this phone')

  await page.goto('/en/progress')
  const check = async () => {
    await expect(value(page, 'workouts')).toHaveText('1')
    await expect(value(page, 'current-streak')).toHaveText('1')
    await expect(muscles(page).first()).toHaveText(/Chest\s*1$/)
  }
  await check()
  await expect(page.getByText('These results are only on this phone.')).toBeVisible()

  await signIn(page, newcomer, '/en/progress')
  await check()
  await expect
    .poll(async () => (await service().from('workout_logs').select('id').eq('user_id', newcomer.id)).data?.length)
    .toBe(1)
  await page.reload()
  await check()
})

test('fits a 360 px phone, and the navigation leads here and on to history', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await signIn(page, regular, '/en')
  const nav = page.getByRole('navigation', { name: 'Main menu' })
  await nav.getByRole('link', { name: 'Progress' }).click()
  await expect(value(page, 'workouts')).toHaveText('14')
  await expect(nav.getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  // The calendar opens at today.
  await expect(page.locator(`[data-day="${today}"]`)).toBeInViewport()

  await page.getByRole('link', { name: 'All workouts' }).click()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page')
})

test('every workout counts, also past the thousand rows the database gives at a time', async ({ page }) => {
  const veteran = await makeUser('user')
  try {
    await addLogs(
      veteran,
      Array.from({ length: 1050 }, (_, index) => ({ id: crypto.randomUUID(), localDate: addDays(today, -index), durationSeconds: 60, kcal: 1 })),
    )
    // Without paging the database really does stop at a thousand.
    expect((await service().from('workout_logs').select('id').eq('user_id', veteran.id)).data).toHaveLength(1000)
    await signIn(page, veteran, '/en/progress')
    await expect(value(page, 'workouts')).toHaveText('1,050')
    await expect(value(page, 'longest-streak')).toHaveText('Longest: 1,050 days')
  } finally {
    await removeUser(veteran)
  }
})
