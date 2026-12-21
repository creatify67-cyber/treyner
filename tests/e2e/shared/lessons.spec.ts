import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase, makePublishedExercise, makeUser, removeExercise, removeUser, service, signIn, type TestExercise, type TestUser,
} from '../supabase'

// Lessons show only when they are switched on for the whole app, so these run with the shared tests.
test.skip(!hasSupabase, 'needs the development project keys')
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1280, height: 900 } })

const slug = `e2e-lesson-${crypto.randomUUID().slice(0, 8)}`
let admin: TestUser, exercise: TestExercise & { slug: string }
let flags: object

test.beforeAll(async () => {
  const { data, error } = await service().from('app_settings').select('flags').single()
  if (error) throw error
  flags = data.flags
  ;[admin, exercise] = await Promise.all([makeUser('admin'), makePublishedExercise({ primary_muscles: ['quads'], secondary_muscles: ['glutes'] })])
})
test.afterAll(async () => {
  await service().from('app_settings').update({ flags }).eq('id', 'app')
  await service().from('lessons').delete().eq('slug', slug)
  await Promise.all([removeExercise(exercise), removeUser(admin)])
})

const panel = (page: Page) => page.getByRole('tabpanel')
const save = async (page: Page, button = 'Save') => {
  await panel(page).getByRole('button', { name: button, exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
}
const switchLessons = async (page: Page, on: boolean) => {
  await page.goto('/en/admin/settings')
  await panel(page).getByLabel('Mini-lessons').setChecked(on)
  await save(page)
}
const tab = (page: Page) => page.getByRole('navigation', { name: 'Library' }).getByRole('link', { name: 'Lessons' })

test('an editor makes a lesson with a figure and publishes it', async ({ page }) => {
  await signIn(page, admin, '/en/admin/settings')
  await expect(page.getByTestId('admin-menu')).toBeVisible()
  await switchLessons(page, false)
  await page.goto('/en/admin/lessons')
  await expect(page.getByText('Lessons are switched off in Settings, so nobody sees them yet.')).toBeVisible()
  await page.getByRole('link', { name: 'New lesson' }).click()
  await page.getByLabel('Address').fill(slug)
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(slug)

  await panel(page).getByLabel('Find an exercise').fill(exercise.name)
  await panel(page).getByRole('button', { name: `Add: ${exercise.name}` }).click()
  await save(page)
  for (const language of ['Uzbek', 'Russian', 'English']) {
    await page.getByRole('tab', { name: language, exact: true }).click()
    await panel(page).getByLabel('Title').fill(`Squats, ${language}`)
    await expect(panel(page).getByRole('button', { name: 'Save as reviewed' }), 'a lesson needs words').toBeDisabled()
    await panel(page).getByLabel('Text').fill(`Words in ${language}.\n\n- first\n- second`)
    await save(page, 'Save as reviewed')
  }
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByTestId('lesson-status').filter({ visible: true })).toHaveText('Published')

  // Published, but the whole part of the app is off.
  await page.goto('/en/exercises')
  await expect(page.getByRole('navigation', { name: 'Library' })).toBeVisible()
  await expect(tab(page)).toHaveCount(0)
  for (const path of ['/en/lessons', `/en/lessons/${slug}`]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }), path).toHaveText('Page not found')
  }
})

test('once lessons are on, a visitor reads it from the library and from the exercise', async ({ page, browser }) => {
  await signIn(page, admin, '/en/admin/settings')
  await expect(page.getByTestId('admin-menu')).toBeVisible()
  await switchLessons(page, true)

  const visitor = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage()
  await visitor.goto('/en/exercises')
  await tab(visitor).click()
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Mini-lessons')
  await visitor.getByRole('link', { name: 'Squats, English' }).click()
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Squats, English')
  const main = visitor.getByRole('main').filter({ visible: true })
  await expect(main.getByText('Words in English.')).toBeVisible()
  await expect(main.getByRole('listitem').filter({ hasText: /^(first|second)$/ })).toHaveCount(2)
  await expect(main.getByRole('img', { name: exercise.name })).toBeVisible()
  await expect(main.getByText('Main muscles: Quads.')).toBeVisible()
  await main.getByRole('link', { name: exercise.name }).click()
  await expect(visitor).toHaveURL(new RegExp(`/en/exercises/${exercise.slug}$`))
  await visitor.getByRole('link', { name: 'Squats, English' }).filter({ visible: true }).click()
  await expect(visitor).toHaveURL(new RegExp(`/en/lessons/${slug}$`))

  for (const [prefix, name] of [['', 'Darslar'], ['/ru', 'Уроки'], ['/en', 'Lessons']]) {
    // Without the language remembered from the page before, an address with no prefix is Uzbek.
    await visitor.context().clearCookies({ name: 'NEXT_LOCALE' })
    await visitor.goto(`${prefix}/lessons`)
    await expect(visitor.getByRole('link', { name })).toBeVisible()
    const cut = await visitor.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main nav a')].filter((link) => link.scrollWidth > link.clientWidth || link.offsetHeight > 48).map((link) => link.innerText),
    )
    expect(cut, `${name}: every tab fits on one line`).toEqual([])
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  }
  await visitor.context().close()
})
