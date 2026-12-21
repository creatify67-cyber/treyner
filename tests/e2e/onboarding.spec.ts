import { expect, test, type Page } from '@playwright/test'
import { localDate } from '@/lib/player/local-date'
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

// Only someone with a stability ball gets this one, and then it is the best match every time it may be chosen.
const slug = `e2e-start-${crypto.randomUUID().slice(0, 8)}`
const title = `Ball ${slug}`
const today = localDate(new Date())
let exercise: TestExercise
let workoutId: string
const users: TestUser[] = []
const newUser = async () => {
  const user = await makeUser('user')
  users.push(user)
  return user
}

test.beforeAll(async () => {
  exercise = await makePublishedExercise({ equipment: ['stability-ball'] })
  workoutId = await makeWorkout({
    slug,
    titles: { uz: title, ru: title, en: title },
    items: [{ exercise, seconds: 5, rest: 0 }],
    goal: 'mobility',
    body_area: 'core',
  })
})
test.afterAll(async () => {
  await Promise.all(users.map(removeUser))
  await removeWorkout(slug)
  await removeExercise(exercise)
})

const heading = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
const next = (page: Page) => page.getByRole('button', { name: 'Next' }).click()

/** Answers every question up to the first week. */
async function answer(page: Page, { days = 3, weight = '' as string | null } = {}) {
  await heading(page, 'What is your goal?')
  await page.getByRole('radio', { name: 'Mobility' }).check()
  await next(page)
  await heading(page, 'How fit are you now?')
  await page.getByRole('radio', { name: 'Beginner' }).check()
  await next(page)
  await heading(page, 'How many days a week will you train?')
  await page.getByRole('radio', { name: String(days), exact: true }).check()
  await next(page)
  await heading(page, 'What do you want to work on most?')
  await page.getByRole('checkbox', { name: 'Core' }).check()
  await next(page)
  await heading(page, 'What equipment do you have?')
  await page.getByRole('checkbox', { name: 'Stability ball' }).check()
  await next(page)
  if (weight !== null) {
    await heading(page, 'How much do you weigh?')
    await page.getByLabel('Weight, kg').fill(weight)
    await next(page)
  }
  await heading(page, 'Your first week')
}
const plansOf = async (user: TestUser) =>
  (await service().from('user_plans').select('kind, start_date, days, ended_on').eq('user_id', user.id).order('edited_at')).data!

test('a guest answers, starts, and Home shows the workout of the day; signing in keeps it', async ({ page }) => {
  await page.goto('/en')
  await page.getByRole('link', { name: 'Make my plan' }).click()
  await answer(page, { weight: '72,5' })
  const week = page.getByRole('list', { name: 'Your first week' }).getByRole('listitem')
  await expect(week).toHaveCount(7)
  await expect(week.first()).toContainText(title)
  await expect(week.nth(1)).toContainText('Rest')
  await page.getByRole('button', { name: 'Start my plan' }).click()

  await heading(page, 'Today')
  const card = page.getByRole('region', { name: 'Your plan' })
  await expect(card).toContainText(title)
  await expect(card).toContainText('Day 1 of 28')
  await expect(card.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('href', `/en/workouts/${slug}/play`)
  await page.reload()
  await expect(card).toContainText(title)

  const user = await newUser()
  await signIn(page, user, '/en')
  await expect(card).toContainText(title)
  await expect.poll(async () => (await plansOf(user)).length).toBe(1)
  const [plan] = await plansOf(user)
  expect(plan).toMatchObject({ kind: 'plan', start_date: today, ended_on: null })
  expect(plan.days).toHaveLength(28)
  expect(plan.days[0]).toBe(workoutId)
  const db = service()
  await expect
    .poll(async () => (await db.from('profiles').select('goal, level, days_per_week, focus_areas, equipment, language').eq('id', user.id).single()).data)
    .toEqual({ goal: 'mobility', level: 'beginner', days_per_week: 3, focus_areas: ['core'], equipment: ['stability-ball'], language: 'en' })
  await expect.poll(async () => (await db.from('body_metrics').select('weight_kg').eq('user_id', user.id)).data).toEqual([{ weight_kg: 72.5 }])
})

test('doing it again starts from the last answers, skips the weight that is known, and replaces the plan', async ({ page }) => {
  const user = await newUser()
  await signIn(page, user, '/en/start')
  await answer(page, { weight: '80' })
  await page.getByRole('button', { name: 'Start my plan' }).click()
  await heading(page, 'Today')

  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Profile' }).click()
  await expect(page.getByText('Stability ball')).toBeVisible()
  await page.getByRole('link', { name: 'Change answers and plan' }).click()
  await heading(page, 'What is your goal?')
  await expect(page.getByRole('radio', { name: 'Mobility' })).toBeChecked()
  await answer(page, { days: 7, weight: null })
  await expect(page.getByText('This replaces your current plan.')).toBeVisible()
  await page.getByRole('button', { name: 'Start my plan' }).click()
  await heading(page, 'Today')
  await expect.poll(async () => (await plansOf(user)).map((plan) => plan.ended_on).sort()).toEqual([today, null].sort())
  await expect(page.getByRole('region', { name: 'Your plan' })).toContainText('Day 1 of 28')
})

test('a question needs an answer, a slip is explained, Back keeps answers, and nothing that fits is said plainly', async ({ page }) => {
  await page.goto('/en/start')
  await heading(page, 'What is your goal?')
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
  await page.getByRole('radio', { name: 'Build muscle' }).check()
  await next(page)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('radio', { name: 'Build muscle' })).toBeChecked()
  await next(page)
  await page.getByRole('radio', { name: 'Beginner' }).check()
  await next(page)
  // Three days are suggested; focus and equipment may stay empty.
  await expect(page.getByRole('radio', { name: '3', exact: true })).toBeChecked()
  for (let step = 0; step < 3; step += 1) await next(page)
  await heading(page, 'How much do you weigh?')
  await page.getByLabel('Weight, kg').fill('7')
  await next(page)
  await expect(page.getByText('Enter a weight from 20 to 400 kg, such as 72.5.')).toBeVisible()
  await page.getByLabel('Weight, kg').fill('')
  await next(page)
  await heading(page, 'Your first week')
})

test('works with the keyboard alone, and every choice is big enough for a thumb', async ({ page }) => {
  await page.goto('/en/start')
  await heading(page, 'What is your goal?')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  const small = await page.locator('main label, main button, main a, main select').evaluateAll((all) =>
    all.filter((item) => item.getBoundingClientRect().height < 44 && !item.querySelector('select')).map((item) => item.outerHTML.slice(0, 90)),
  )
  expect(small).toEqual([])
  await page.getByRole('radio').first().focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('Enter')
  await heading(page, 'How fit are you now?')
  // The new question is read out: focus moves to it.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})
