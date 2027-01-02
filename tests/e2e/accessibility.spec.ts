import { expect, test } from '@playwright/test'
import { problems, settled } from './looks'
import { hasSupabase, makePublishedExercise, makeWorkout, removeExercise, removeWorkout, type TestExercise } from './supabase'

const pages = ['', '/workouts', '/plans', '/exercises', '/progress', '/progress/body', '/history', '/my-plan', '/profile', '/credits', '/privacy', '/start', '/sign-in', '/forgot-password', '/offline']

// Russian has the longest words, Uzbek is the main language.
for (const [scheme, prefix] of [['light', ''], ['dark', '/ru']] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme })
    for (const path of pages) {
      test(`${prefix}${path || '/'} (${scheme})`, async ({ page }) => {
        await settled(page, `${prefix}${path}` || '/')
        expect(await problems(page)).toEqual([])
      })
    }
  })
}

test('every page has a title of its own', async ({ page }) => {
  const titles: string[] = []
  for (const path of pages) {
    await page.goto(`/en${path}`)
    titles.push(await page.title())
  }
  expect(titles[0]).toBe('TREYNER')
  expect(new Set(titles).size).toBe(pages.length)
  expect(titles.slice(1).filter((title) => !title.endsWith(' · TREYNER'))).toEqual([])
})

test.describe('with content', () => {
  test.skip(!hasSupabase, 'needs the development project keys')
  const slug = `e2e-axe-${crypto.randomUUID().slice(0, 8)}`
  let squat: TestExercise & { slug: string }
  test.beforeAll(async () => {
    squat = await makePublishedExercise()
    await makeWorkout({ slug, titles: { uz: `Sinov ${slug}`, ru: `Тест ${slug}`, en: `Test ${slug}` }, items: [{ exercise: squat, reps: 5, rest: 20 }, { exercise: squat, seconds: 10, rest: 0 }] })
  })
  test.afterAll(async () => {
    await removeWorkout(slug)
    await removeExercise(squat)
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`a workout, an exercise and every step of the player (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      const button = (name: string) => page.getByRole('button', { name, exact: true }).click()
      const check = async (where: string) => expect(await problems(page), where).toEqual([])
      await settled(page, `/en/exercises/${squat.slug}`)
      await check('exercise')
      await settled(page, `/en/workouts/${slug}`)
      await expect(page).toHaveTitle(`Test ${slug} · TREYNER`)
      await check('workout')
      await settled(page, `/en/workouts/${slug}/play`)
      await check('before the start')
      await button('Start')
      await check('get ready')
      await button('Start now')
      await check('learn card')
      await button('Got it')
      await check('exercise step')
      await button('Leave')
      await check('leave question')
      await button('Keep going')
      await button('Done')
      await check('rest')
      await button('Skip rest')
      await button('Skip')
      await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
      await check('finish')
      await settled(page, '/en/history')
      await check('history')
      await settled(page, '/en/progress')
      await check('progress')
    })
  }
})
