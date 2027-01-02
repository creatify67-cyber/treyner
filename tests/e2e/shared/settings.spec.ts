import { expect, test, type Page } from '@playwright/test'
import { problems, settled } from '../looks'
import {
  hasSupabase, makePlan, makePublishedExercise, makeUser, makeWorkout, removeExercise, removePlan, removeUser, removeWorkout,
  service, signIn, type TestExercise, type TestUser,
} from '../supabase'

// These tests change settings the whole app shares, so they run after all the others, one by one,
// and put back what was there.
test.skip(!hasSupabase, 'needs the development project keys')
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1280, height: 800 } })

const run = crypto.randomUUID().slice(0, 8)
const slug = `e2e-shared-${run}`
let admin: TestUser, exercise: TestExercise, workout: string
let before: { default_rest_seconds: number; flags: object; texts: object }

test.beforeAll(async () => {
  const { data, error } = await service().from('app_settings').select('default_rest_seconds, flags, texts').single()
  if (error) throw error
  before = data
  ;[admin, exercise] = await Promise.all([makeUser('admin'), makePublishedExercise()])
  workout = await makeWorkout({ slug, titles: { uz: run, ru: run, en: run }, items: [{ exercise, seconds: 5 }] })
  await makePlan({ slug, title: `Challenge ${run}`, days: [workout, null] })
})
test.afterAll(async () => {
  await service().from('app_settings').update(before).eq('id', 'app')
  await removePlan(slug)
  await removeWorkout(slug)
  await Promise.all([removeExercise(exercise), removeUser(admin)])
})

const panel = (page: Page) => page.getByRole('tabpanel')
const save = async (page: Page) => {
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
}

test('the default rest fills new rows in the workout builder', async ({ page }) => {
  await signIn(page, admin, '/en/admin/settings')
  await panel(page).getByLabel('Default rest (s)').fill('75')
  await save(page)
  await page.goto(`/en/admin/workouts/${workout}`)
  await panel(page).getByLabel('Find an exercise').fill(exercise.name)
  await panel(page).getByRole('button', { name: `Add: ${exercise.name}` }).click()
  await expect(panel(page).getByLabel(`Rest (s): ${exercise.name}`).last()).toHaveValue('75')
})

test('a text is changed in one language and comes back when emptied', async ({ page }) => {
  const words = `Words ${run}`
  await signIn(page, admin, '/en/admin/settings')
  await page.getByRole('tab', { name: 'App texts' }).click()
  const field = panel(page).getByRole('group', { name: 'Progress: no streak yet' }).getByLabel('English')
  await expect(field).toHaveAttribute('placeholder', 'Finish a workout today to start a streak.')
  await field.fill(words)
  await save(page)
  await page.goto('/en/progress')
  await expect(page.getByText(words)).toBeVisible()
  await page.goto('/ru/progress')
  await expect(page.getByText(words)).toHaveCount(0)

  await page.goto('/en/admin/settings')
  await page.getByRole('tab', { name: 'App texts' }).click()
  await expect(field).toHaveValue(words)
  await field.fill('{oops}')
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toContainText('Not saved.')
  await field.fill('')
  await save(page)
  await page.goto('/en/progress')
  await expect(page.getByText('Finish a workout today to start a streak.')).toBeVisible()
})

test('challenges can be switched off and on', async ({ page }) => {
  await signIn(page, admin, '/en/plans')
  const link = page.getByRole('link', { name: `Challenge ${run}` })
  await expect(link).toBeVisible()
  await page.goto('/en/admin/settings')
  await panel(page).getByLabel('Challenges').uncheck()
  await save(page)
  await page.goto('/en/plans')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await expect(link).toHaveCount(0)
  await page.goto(`/en/plans/${slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')

  await page.goto('/en/admin/settings')
  await panel(page).getByLabel('Challenges').check()
  await save(page)
  await page.goto(`/en/plans/${slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Challenge ${run}`)
})

test('asking a code of all staff needs one from yourself first', async ({ page }) => {
  await signIn(page, admin, '/en/admin/settings')
  await page.getByRole('tab', { name: 'Sign-in codes' }).click()
  await expect(panel(page).getByRole('button', { name: 'Ask all staff for a code' })).toBeDisabled()
  await expect(panel(page).getByText('First add an authenticator yourself and sign in with its code.')).toBeVisible()
  await panel(page).getByRole('link', { name: 'Sign-in codes' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign-in codes')
})

const general = async (page: Page, name: string, on: boolean) => {
  await page.goto('/en/admin/settings')
  await panel(page).getByLabel(name, { exact: true }).setChecked(on)
  await save(page)
}

test.describe('new accounts with email, once an admin opens them', () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await signIn(page, admin, '/en/admin/settings')
    await general(page, 'New accounts with email', true)
    await page.close()
  })
  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await signIn(page, admin, '/en/admin/settings')
    await general(page, 'New accounts with email', false)
    await page.close()
  })

  for (const prefix of ['', '/ru'])
    test(`the form is easy to use on a small phone (${prefix || '/'})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 })
      await settled(page, `${prefix}/sign-up`)
      await expect(page.getByRole('checkbox')).toBeVisible()
      expect(await problems(page)).toEqual([])
    })

  test('nobody signs up without agreeing, and the policy is one tap away', async ({ page }) => {
    await page.goto('/en/sign-up')
    await page.getByLabel('Email').fill('someone@example.com')
    await page.getByLabel('Password').fill('long enough')
    const posts: string[] = []
    page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('checkbox')).toBeFocused()
    expect(posts).toEqual([])
    // Also when somebody goes around the browser's own check.
    await page.getByRole('checkbox').evaluate((box: HTMLInputElement) => (box.required = false))
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByTestId('form-message')).toHaveText('Tick the box to agree before you go on.')
    await expect(page.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/en/privacy')
  })

  test('short passwords are stopped before anything is sent', async ({ page }) => {
    await page.goto('/en/sign-up')
    await page.getByLabel('Email').fill('someone@example.com')
    await page.getByLabel('Password').fill('short')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByLabel('Password')).toBeFocused()
    await expect(page.getByTestId('form-message')).toHaveCount(0)
  })
})

test('a way to sign in that is switched off is not offered, and email stays', async ({ page }) => {
  await signIn(page, admin, '/en/admin/settings')
  await general(page, 'Sign in with Google', false)
  await page.context().clearCookies()
  await page.goto('/en/sign-in')
  await expect(page.getByRole('button', { name: 'Continue with Telegram' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0)
  await signIn(page, admin, '/en/admin/settings')
  await general(page, 'Sign in with Google', true)
})
