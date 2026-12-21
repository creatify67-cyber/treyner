import { expect, test, type Page } from '@playwright/test'
import { localDate } from '@/lib/player/local-date'
import { addDays } from '@/lib/progress/days'
import {
  addLogs,
  hasSupabase,
  makePlan,
  makePublishedExercise,
  makeUser,
  makeWorkout,
  removeExercise,
  removePlan,
  removeUser,
  removeWorkout,
  service,
  signIn,
  type TestExercise,
  type TestUser,
  withoutBrowserCache,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

const run = crypto.randomUUID().slice(0, 8)
const today = localDate(new Date())
const workouts = { a: `e2e-pa-${run}`, b: `e2e-pb-${run}`, gone: `e2e-pg-${run}` }
const challenges = { thirty: `e2e-c30-${run}`, other: `e2e-co-${run}` }
let exercise: TestExercise
let a: string, b: string, gone: string, thirty: string
const users: TestUser[] = []
const newUser = async () => {
  const user = await makeUser('user')
  users.push(user)
  return user
}

test.beforeAll(async () => {
  exercise = await makePublishedExercise()
  const make = (slug: string) =>
    makeWorkout({ slug, titles: { uz: slug, ru: slug, en: slug }, items: [{ exercise, seconds: 5, rest: 0 }] })
  ;[a, b, gone] = await Promise.all([make(workouts.a), make(workouts.b), make(workouts.gone)])
  ;[thirty] = await Promise.all([
    makePlan({ slug: challenges.thirty, title: `Thirty ${run}`, days: Array.from({ length: 30 }, (_, index) => (index % 2 ? null : a)) }),
    makePlan({ slug: challenges.other, title: `Other ${run}`, days: [b, null] }),
  ])
  const offline = await service().from('workouts').update({ status: 'draft' }).eq('id', gone)
  if (offline.error) throw offline.error
})
test.afterAll(async () => {
  await Promise.all(users.map(removeUser))
  await Promise.all(Object.values(challenges).map(removePlan))
  await Promise.all(Object.values(workouts).map(removeWorkout))
  await removeExercise(exercise)
})

/** A challenge someone began `daysAgo` days ago. */
async function follow(user: TestUser, days: (string | null)[], daysAgo: number, kind = 'challenge') {
  const { error } = await service().from('user_plans').insert({
    id: crypto.randomUUID(),
    user_id: user.id,
    kind,
    titles: { en: 'Followed' },
    start_date: addDays(today, -daysAgo),
    days,
    edited_at: new Date(Date.now() - daysAgo * 86_400_000 - 1000).toISOString(),
  })
  if (error) throw error
}
const card = (page: Page, name = 'Your challenge') => page.getByRole('region', { name })
const strip = (page: Page) => page.getByRole('list', { name: 'This week' }).getByRole('listitem')
const stateToday = (page: Page) => page.locator(`[data-date="${today}"]`)

test('join a 30-day challenge, do its first day, and Home shows both', async ({ page }) => {
  await page.goto('/en/plans')
  await page.getByRole('link', { name: `Thirty ${run}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Thirty ${run}`)
  await expect(page.getByText('30 days, 15 workouts').filter({ visible: true })).toBeVisible()
  await page.getByRole('button', { name: 'Start today' }).click()

  await expect(card(page)).toContainText('Day 1 of 30')
  await expect(card(page)).toContainText(workouts.a)
  await expect(stateToday(page)).toContainText('workout planned')

  await page.clock.install()
  await card(page).getByRole('link', { name: 'Start', exact: true }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true })
  await expect(button('Start')).toBeEnabled()
  await button('Start').click()
  await page.clock.runFor(5_500)
  await button('Got it').click()
  await page.clock.runFor(6_000)
  await expect(page.getByTestId('save-status')).toContainText('Saved on this phone')

  await page.goto('/en')
  await expect(card(page)).toContainText('Done for today')
  await expect(stateToday(page)).toContainText('workout done')
  await expect(page.getByRole('link', { name: '1 day in a row' })).toBeVisible()

  // The plan page still knows it is mine, and the whole calendar shows the first day done.
  await page.goto(`/en/plans/${challenges.thirty}`)
  await expect(page.getByText('You are in it: day 1 of 30.')).toBeVisible()
  await page.goto('/en/my-plan')
  await expect(page.getByRole('button', { name: /^Day 1, .*done/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Day 2, [^:]+: Rest$/ })).toBeVisible()
})

test('a rest day says what comes next and keeps the streak', async ({ page }) => {
  const user = await newUser()
  await follow(user, [a, null, b], 1)
  await addLogs(user, [{ id: crypto.randomUUID(), localDate: addDays(today, -1), durationSeconds: 60, kcal: 1 }])
  // A day later: yesterday was rest, so the streak goes on.
  await signIn(page, user, '/en')
  await expect(card(page)).toContainText('Rest day')
  await expect(card(page)).toContainText(`Next: ${workouts.b}`)
  await page.clock.setFixedTime(new Date(`${addDays(today, 1)}T10:00:00`))
  await page.goto('/en/progress')
  await expect(page.getByTestId('current-streak').filter({ visible: true })).toHaveText('1')
})

test('a missed day shows, a day whose workout went offline offers another, and the end is said', async ({ page }) => {
  const [late, stuck, finished] = [await newUser(), await newUser(), await newUser()]
  await follow(late, [a, b, a], 1)
  await signIn(page, late, '/en/my-plan')
  await expect(page.getByRole('button', { name: /^Day 1, .*missed/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Day 2, .*today/ })).toBeVisible()

  await page.context().clearCookies()
  await follow(stuck, [gone, a], 0)
  await signIn(page, stuck, '/en')
  await expect(card(page)).toContainText("Today's workout is not available right now.")
  await expect(card(page).getByRole('link', { name: 'Choose another workout' })).toHaveAttribute('href', '/en/workouts')
  await expect(card(page).getByRole('link', { name: 'Start', exact: true })).toHaveCount(0)

  await page.context().clearCookies()
  await follow(finished, [a, null], 2)
  await signIn(page, finished, '/en')
  await expect(card(page)).toContainText('Finished! You did 0 of 1 workouts.')
  await expect(card(page).getByRole('link', { name: 'Choose a new challenge' })).toBeVisible()
})

test('stop, undo, and starting another ends the first', async ({ page }) => {
  const user = await newUser()
  await follow(user, [a, b], 0)
  await signIn(page, user, '/en/my-plan')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('You are not following a plan.')).toBeVisible()
  const ends = async () => (await service().from('user_plans').select('ended_on').eq('user_id', user.id)).data!.map((plan) => plan.ended_on)
  await expect.poll(ends).toEqual([today])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect.poll(ends).toEqual([null])

  await page.goto(`/en/plans/${challenges.other}`)
  await expect(page.getByText('Your current challenge will end.')).toBeVisible()
  await page.getByRole('button', { name: 'Start today' }).click()
  await expect(card(page)).toContainText(`Other ${run}`)
  await expect.poll(async () => (await ends()).sort()).toEqual([today, null].sort())
})

test('an editor withdraws a challenge: the person in it goes on, a visitor no longer finds it', async ({ page }) => {
  await page.goto(`/en/plans/${challenges.thirty}`)
  await page.getByRole('button', { name: 'Start today' }).click()
  await expect(card(page)).toContainText('Day 1 of 30')
  const change = async (status: string) => {
    const { error } = await service().from('plans').update({ status }).eq('id', thirty)
    if (error) throw error
  }
  await change('draft')
  try {
    await page.reload()
    await expect(card(page)).toContainText(`Thirty ${run}`)
    expect((await page.goto(`/en/plans/${challenges.thirty}`))?.status()).toBeLessThan(500)
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  } finally {
    await change('published')
  }
})

test('the week, the library tabs and a plan fit a 360 px phone', async ({ page }) => {
  await withoutBrowserCache(page)
  const user = await newUser()
  await follow(user, Array.from({ length: 30 }, (_, index) => (index % 3 ? null : a)), 4)
  await signIn(page, user, '/en')
  await expect(strip(page)).toHaveCount(7)
  for (const path of ['/en', '/en/my-plan', '/en/plans', `/en/plans/${challenges.thirty}`, '/en/workouts', '/en/exercises', '/en/profile']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360)
  }
  const tabs = page.getByRole('navigation', { name: 'Library' }).filter({ visible: true })
  await page.goto('/en/workouts')
  await tabs.getByRole('link', { name: 'Plans' }).click()
  await expect(page).toHaveURL(/\/en\/plans$/)
  await expect(tabs.getByRole('link', { name: 'Plans' })).toHaveAttribute('aria-current', 'page')
})
