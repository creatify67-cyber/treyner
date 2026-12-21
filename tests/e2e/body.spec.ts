import { expect, test, type Page } from '@playwright/test'
import { localDate } from '@/lib/player/local-date'
import { addDays } from '@/lib/progress/days'
import { hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

const today = localDate(new Date())
const users: TestUser[] = []
const newUser = async () => {
  const user = await makeUser('user')
  users.push(user)
  return user
}
test.afterAll(async () => {
  await Promise.all(users.map(removeUser))
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const weight = (page: Page) => page.getByLabel('Weight, kg')
const entries = (page: Page) => page.getByRole('list', { name: 'Your entries' }).getByRole('listitem')
const save = async (page: Page, text: string) => {
  await weight(page).fill(text)
  await button(page, 'Save').click()
}
const stored = async (user: TestUser) =>
  (await service().from('body_metrics').select('date, weight_kg, waist_cm').eq('user_id', user.id).order('date')).data

test('a weight typed with a comma is saved, drawn, changed, removed and brought back', async ({ page }) => {
  const user = await newUser()
  await signIn(page, user, '/en/progress/body')
  await expect(page.getByText('No entries yet.')).toBeVisible()

  await save(page, '72,5')
  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page)).toContainText('72.5 kg')
  await expect.poll(() => stored(user)).toEqual([{ date: today, weight_kg: 72.5, waist_cm: null }])

  // Another day, chosen by its date.
  await page.getByLabel('Date').fill(addDays(today, -10))
  await expect(weight(page)).toHaveValue('')
  await save(page, '74')
  await expect(entries(page)).toHaveCount(2)
  await expect(page.getByTestId('chart-value')).toHaveText('72.5 kg')
  await expect(page.getByTestId('chart-change')).toContainText('−1.5 kg')
  const chart = page.getByRole('group', { name: /Weight over time/ })
  await chart.press('ArrowLeft')
  await expect(page.getByTestId('chart-value')).toHaveText('74 kg')

  // Today again: its values come back into the form, and saving replaces them.
  await page.getByRole('button', { name: /^Edit/ }).first().click()
  await expect(page.getByLabel('Date')).toHaveValue(today)
  await expect(weight(page)).toHaveValue('72.5')
  await page.getByText('Measurements', { exact: true }).click()
  await page.getByLabel('Waist, cm').fill('80,5')
  await save(page, '71.8')
  await expect(entries(page)).toHaveCount(2)
  await expect(entries(page).first()).toContainText('71.8 kg')
  await expect(entries(page).first()).toContainText('80.5 cm')
  await expect.poll(async () => (await stored(user))?.at(-1)).toEqual({ date: today, weight_kg: 71.8, waist_cm: 80.5 })

  await page.getByRole('button', { name: /^Remove/ }).first().click()
  await expect(entries(page)).toHaveCount(1)
  await expect.poll(async () => (await stored(user))?.at(-1)).toEqual({ date: today, weight_kg: null, waist_cm: null })
  await button(page, 'Undo').click()
  await expect(entries(page).first()).toContainText('71.8 kg')
  await expect.poll(async () => (await stored(user))?.at(-1)).toEqual({ date: today, weight_kg: 71.8, waist_cm: 80.5 })
})

test('a slip of the finger is refused with a message, and nothing is saved', async ({ page }) => {
  const user = await newUser()
  await signIn(page, user, '/en/progress/body')
  for (const wrong of ['7', '725', 'abc']) {
    await save(page, wrong)
    await expect(page.getByText('Enter a weight from 20 to 400 kg, such as 72.5.')).toBeVisible()
    await expect(weight(page)).toHaveAttribute('aria-invalid', 'true')
  }
  await save(page, ' ')
  await expect(page.getByText('Enter at least one number.')).toBeVisible()
  await page.getByLabel('Date').fill(addDays(today, 1))
  await save(page, '70')
  await expect(page.getByText('Choose a day up to today.')).toBeVisible()
  await expect(page.getByText('No entries yet.')).toBeVisible()
  expect(await stored(user)).toEqual([])
})

test('an entry made offline waits, then reaches the account', async ({ page, context }) => {
  const user = await newUser()
  await signIn(page, user, '/en/progress/body')
  await expect(weight(page)).toBeVisible()
  await context.setOffline(true)
  await save(page, '70')
  await expect(entries(page)).toContainText('Waiting to sync')
  expect(await stored(user)).toEqual([])
  await context.setOffline(false)
  await expect.poll(() => stored(user)).toEqual([{ date: today, weight_kg: 70, waist_cm: null }])
  await expect(entries(page).getByText('Waiting to sync')).toHaveCount(0)
})

test('a day changed again while the first save is on its way ends with the last value', async ({ page }) => {
  const user = await newUser()
  await signIn(page, user, '/en/progress/body')
  await expect(weight(page)).toBeVisible()
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let first = true
  await page.route('**/*', async (route) => {
    if (first && route.request().headers()['next-action']) {
      first = false
      await held
    }
    await route.continue()
  })
  await save(page, '70')
  await expect(entries(page)).toContainText('70 kg')
  await save(page, '71')
  await expect(entries(page)).toContainText('71 kg')
  release()
  await expect.poll(async () => (await stored(user))?.at(0)?.weight_kg).toBe(71)
  await expect(entries(page).getByText('Waiting to sync')).toHaveCount(0)
  await expect(entries(page)).toContainText('71 kg')
})

test("a guest's entry moves into the account that signs in, without replacing a newer one, and no other account sees it", async ({ page }) => {
  const [user, other] = [await newUser(), await newUser()]
  const old = addDays(today, -1)
  await page.goto('/en/progress/body')
  await save(page, '80')
  await expect(entries(page)).toContainText('80 kg')
  await page.getByLabel('Date').fill(old)
  await save(page, '81')
  await expect(entries(page)).toHaveCount(2)
  await expect(page.getByText('These entries are only on this phone.')).toBeVisible()
  // Without an account there is nowhere to send them.
  await expect(page.getByText('Waiting to sync')).toHaveCount(0)
  // Meanwhile the account got yesterday's weight from another phone.
  const added = await service()
    .from('body_metrics')
    .insert({ user_id: user.id, date: old, weight_kg: 65, edited_at: new Date(Date.now() + 60_000).toISOString() })
  if (added.error) throw added.error

  await signIn(page, user, '/en/progress/body')
  await expect
    .poll(() => stored(user))
    .toEqual([
      { date: old, weight_kg: 65, waist_cm: null },
      { date: today, weight_kg: 80, waist_cm: null },
    ])
  await expect(entries(page).nth(1)).toContainText('65 kg')

  await page.context().clearCookies()
  await signIn(page, other, '/en/progress/body')
  await expect(page.getByText('No entries yet.')).toBeVisible()
  expect(await stored(other)).toEqual([])
})

test('Progress shows the newest weight; the page fits a 360 px phone with buttons big enough for a thumb', async ({ page }) => {
  const user = await newUser()
  const added = await service()
    .from('body_metrics')
    .insert(
      Array.from({ length: 40 }, (_, index) => ({
        user_id: user.id,
        date: addDays(today, -index * 12),
        weight_kg: 70 + index / 10,
        edited_at: new Date().toISOString(),
      })),
    )
  if (added.error) throw added.error
  await signIn(page, user, '/en/progress')
  await expect(page.getByTestId('latest-weight')).toHaveText('70 kg')
  await page.getByRole('link', { name: 'Weight and measurements' }).click()
  await expect(entries(page).first()).toContainText('70 kg')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  const small = await page.getByRole('main').filter({ visible: true }).locator('button, select, input, summary').evaluateAll((all) =>
    all.filter((item) => item.checkVisibility() && item.getBoundingClientRect().height < 44).map((item) => item.outerHTML.slice(0, 80)),
  )
  expect(small).toEqual([])
  // The period changes what is drawn.
  await page.getByLabel('Period').selectOption('all')
  await expect(page.getByTestId('chart-change')).toContainText('−3.9 kg')
  await page.getByLabel('Period').selectOption('months3')
  await expect(page.getByTestId('chart-change')).toContainText('−0.7 kg')
})

test('an entry dated tomorrow, after flying west, stays inside the chart', async ({ page }) => {
  const user = await newUser()
  const added = await service().from('body_metrics').insert(
    [-2, 0].map((offset) => ({ user_id: user.id, date: addDays(today, offset), weight_kg: 70, edited_at: new Date().toISOString() })),
  )
  if (added.error) throw added.error
  await page.clock.setFixedTime(new Date(`${addDays(today, -1)}T10:00:00`))
  await signIn(page, user, '/en/progress/body')
  await expect(page.getByTestId('chart-value')).toHaveText('70 kg')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
