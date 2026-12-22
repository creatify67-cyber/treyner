import { expect, test, type BrowserContext, type Page } from '@playwright/test'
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

test.use({ serviceWorkers: 'allow' })

/** Addresses in one of the worker's caches, without the site. */
const kept = (page: Page, name = 'treyner-pages') =>
  page.evaluate(async (cache) => {
    if (!(await caches.has(cache))) return []
    return (await (await caches.open(cache)).keys()).map((key) => key.url.replace(location.origin, '')).sort()
  }, name)

/** Opens a page and waits until the worker runs and has its offline pages. */
async function openWithWorker(page: Page, path: string) {
  await page.goto(path)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

const offline = (context: BrowserContext, value = true) => context.setOffline(value)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('a page never opened shows the offline page in its language, and comes back with the connection', async ({ page, context }) => {
  await openWithWorker(page, '/ru/credits')
  await offline(context)
  await page.goto('/ru/progress')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Нет интернета')
  await expect(page).toHaveTitle(/^Нет интернета/)
  await page.goto('/profile')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Internet yoʻq')
  await offline(context, false)
  // It asked for the page again, and the site answered in the language chosen before.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Профиль')
})

test('keeping pages in every language leaves the chosen language alone', async ({ page, context }) => {
  await openWithWorker(page, '/ru/credits')
  await expect.poll(() => kept(page, 'treyner-shell')).toEqual(['/en/offline', '/offline', '/ru/offline'])
  expect((await context.cookies()).find(({ name }) => name === 'NEXT_LOCALE')?.value).toBe('ru')
})

test.describe('with content', () => {
  test.skip(!hasSupabase, 'needs the development project keys')

  const slug = `e2e-off-${crypto.randomUUID().slice(0, 8)}`
  let squat: TestExercise & { slug: string }
  let anna: TestUser
  let boris: TestUser
  let editor: TestUser

  test.beforeAll(async () => {
    squat = await makePublishedExercise({ primary_muscles: ['quads'] })
    await makeWorkout({ slug, titles: { uz: `Sinov ${slug}`, ru: `Тест ${slug}`, en: `Test ${slug}` }, items: [{ exercise: squat, reps: 5, rest: 0 }] })
    ;[anna, boris, editor] = await Promise.all([makeUser('user'), makeUser('user'), makeUser('editor')])
  })
  test.afterAll(async () => {
    // People first: a finished workout of theirs holds on to its exercises.
    await Promise.all([anna, boris, editor].map((user) => removeUser(user)))
    await removeWorkout(slug)
    await removeExercise(squat)
  })

  const workoutsOf = async (user: TestUser) => (await service().from('workout_logs').select('title').eq('user_id', user.id)).data!.map(({ title }) => title)

  test('a workout finished in airplane mode reaches the account afterwards', async ({ page, context }) => {
    await signIn(page, anna, '/en/workouts')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Workouts')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    // Opened inside the app, never as a page of its own.
    await page.getByRole('link', { name: new RegExp(`Test ${slug}`) }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Test ${slug}`)
    await expect.poll(() => kept(page)).toEqual(expect.arrayContaining([`/en/workouts/${slug}`, `/en/workouts/${slug}/play`]))

    // The app is closed, the phone goes offline, and the app is opened again.
    await page.close()
    await offline(context)
    const phone = await context.newPage()
    const errors: string[] = []
    phone.on('pageerror', (error) => errors.push(error.message))
    await phone.goto('/en')
    await expect(phone.getByRole('heading', { level: 1 })).toHaveText('You are offline')
    await phone.getByRole('link', { name: `Test ${slug}` }).click()
    await expect(phone).toHaveURL(new RegExp(`/en/workouts/${slug}$`))
    await phone.getByRole('link', { name: 'Start', exact: true }).click()
    await button(phone, 'Start').click()
    await button(phone, 'Start now').click()
    await button(phone, 'Got it').click()
    await button(phone, 'Done').click()
    await expect(phone.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
    await expect(phone.getByTestId('save-status')).toContainText('Saved on this phone')
    // The way on works too, without a connection.
    await phone.getByRole('link', { name: 'Back to workouts' }).click()
    await expect(phone.getByRole('heading', { level: 1 })).toHaveText('Workouts')
    expect(await workoutsOf(anna)).toEqual([])
    expect(errors).toEqual([])

    await offline(context, false)
    await expect.poll(() => workoutsOf(anna), { timeout: 15_000 }).toEqual([`Test ${slug}`])
    await phone.goto('/en/history')
    await expect(phone.getByText(`Test ${slug}`)).toHaveCount(1)
  })

  test('the library, an exercise and a search open without a connection', async ({ page, context }) => {
    await openWithWorker(page, '/en/exercises')
    await page.goto('/en/exercises')
    await page.goto(`/en/exercises/${squat.slug}`)
    await expect.poll(() => kept(page)).toEqual(['/en/exercises', `/en/exercises/${squat.slug}`])
    await offline(context)
    await page.goto('/en/exercises?q=squat')
    await expect(page).toHaveURL(/\/en\/exercises$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Exercises')
    // From page to page inside the app.
    await page.getByRole('link', { name: squat.name }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(squat.name)
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Progress' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You are offline')
  })

  test("after signing out, nothing of the account's pages is left, also for the next person", async ({ page, context }) => {
    await signIn(page, boris, '/en/profile')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await page.goto(`/en/workouts/${slug}`)
    await expect.poll(() => kept(page)).toEqual([`/en/workouts/${slug}`, `/en/workouts/${slug}/play`])
    // His pages name him; that is why they have to go.
    const player = () => page.evaluate(async (path) => (await (await caches.open('treyner-pages')).match(path))?.text(), `/en/workouts/${slug}/play`)
    expect(await player()).toContain(boris.id)

    await page.goto('/en/profile')
    await button(page, 'Sign out').click()
    await expect(page).toHaveURL(/\/en$/)
    expect(await kept(page)).toEqual([])
    await offline(context)
    await page.goto(`/en/workouts/${slug}/play`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You are offline')
  })

  test('the admin pages, sign-in and personal pages are never kept', async ({ page }) => {
    await signIn(page, editor, '/en/admin/exercises')
    await expect(page.getByTestId('admin-menu')).toBeVisible()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    for (const path of ['/en/admin/exercises', '/en/admin/workouts', '/en/security', '/en', '/en/progress', '/en/history', '/en/profile']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    }
    // One that is kept comes last, so the others had their time.
    await page.goto('/en/plans')
    await expect.poll(() => kept(page)).toEqual(['/en/plans'])
    const everything = await page.evaluate(async () => {
      const all: string[] = []
      for (const name of await caches.keys()) for (const key of await (await caches.open(name)).keys()) all.push(key.url.replace(location.origin, ''))
      return all
    })
    expect(everything.filter((url) => /admin|sign-in|security|progress|history|profile/.test(url))).toEqual([])
  })
})
