import { expect, test, type Page } from '@playwright/test'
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
