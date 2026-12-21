import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase, makePublishedExercise, makeUser, makeWorkout, removeExercise, removeUser, removeWorkout, service, signIn,
  type TestExercise, type TestUser,
  withoutBrowserCache,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 900 }, timezoneId: 'Asia/Tashkent' })

const run = crypto.randomUUID().slice(0, 8)
const slug = `e2e-dash-${run}`
const day = (ago: number) => new Date(Date.now() + 5 * 3_600_000 - ago * 86_400_000).toISOString().slice(0, 10)
let editor: TestUser, member: TestUser, exercise: TestExercise, workout: string

test.beforeAll(async () => {
  ;[editor, member, exercise] = await Promise.all([makeUser('editor'), makeUser('user'), makePublishedExercise()])
  workout = await makeWorkout({ slug, titles: { uz: `Koʻp ${run}`, ru: `Много ${run}`, en: `Many ${run}` }, items: [{ exercise, seconds: 5 }] })
})
test.afterAll(async () => {
  await Promise.all([removeUser(editor), removeUser(member)])
  await removeWorkout(slug)
  await removeExercise(exercise)
})

const chart = (page: Page, name: string) => page.getByRole('region', { name })
const value = async (page: Page, name: string) => Number((await chart(page, name).getByTestId('bar-value').innerText()).replace(/\D/g, ''))

test('finished workouts raise today and yesterday, and the workout is among the top ones', async ({ page }) => {
  await signIn(page, editor, '/en/admin')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard')
  const before = await value(page, 'Workouts finished')
  // Enough to be among the ten most done.
  const { error } = await service().from('workout_logs').insert(
    Array.from({ length: 25 }, (_, index) => ({
      id: crypto.randomUUID(), user_id: member.id, workout_id: workout, title: 'Old name', started_at: `${day(index % 2)}T07:00:00Z`,
      local_date: day(index % 2), duration_seconds: 300, kcal: 417.3,
    })),
  )
  expect(error).toBeNull()
  await page.reload()
  await expect.poll(() => value(page, 'Workouts finished')).toBeGreaterThanOrEqual(before + 13)
  const row = page.getByRole('row').filter({ hasText: `Many ${run}` })
  await expect(row.getByRole('cell').nth(1)).toHaveText('25')
  await expect(row.getByRole('cell').nth(2)).toHaveText('1')

  // The bars are read one day at a time with the arrow keys.
  const workouts = chart(page, 'Workouts finished')
  await workouts.getByRole('group').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(workouts.getByTestId('bar-day')).toHaveText(new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day(1))))
  expect(await value(page, 'Workouts finished')).toBeGreaterThanOrEqual(12)
  await page.keyboard.press('Home')
  await expect(workouts.getByTestId('bar-day')).toHaveText(new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day(29))))

  // Only counts: nothing that points at one person.
  const source = await page.content()
  expect(source).not.toContain(member.email)
  expect(source).not.toContain('417.3')
})

test('seven, thirty or ninety days', async ({ page }) => {
  await signIn(page, editor, '/en/admin')
  const rows = page.getByTestId('days-table').locator('tbody tr')
  await expect(rows).toHaveCount(30)
  for (const days of [7, 90, 30]) {
    await page.getByRole('link', { name: `${days} days`, exact: true }).click()
    await expect(rows).toHaveCount(days)
    await expect(page.getByRole('link', { name: `${days} days`, exact: true })).toHaveAttribute('aria-current', 'page')
  }
  await expect(page.getByText(/people who joined at least 7 days ago/)).toBeVisible()
})

test('opening the app counts the person once for that day', async ({ page }) => {
  await withoutBrowserCache(page)
  const visits = async () => (await service().from('active_days').select('day').eq('user_id', member.id)).data
  await signIn(page, member, '/en')
  await expect.poll(visits).toEqual([{ day: day(0) }])
  const asked: string[] = []
  page.on('request', (request) => request.method() === 'POST' && asked.push(request.postData() ?? ''))
  await page.goto('/en/progress')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(asked.filter((body) => body.includes(day(0))), 'asked only once a day').toEqual([])
  expect(await visits()).toEqual([{ day: day(0) }])
})
