import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'
import { hasSupabase, makePublishedExercise, makeWorkout, removeExercise, removeWorkout, withoutBrowserCache, type TestExercise } from './supabase'

// axe-core comes with eslint-config-next, so it needs no package of its own here.
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

type AxeResult = { violations: { id: string; help: string; nodes: { target: string[]; failureSummary: string }[] }[] }

/** WCAG 2.1 A and AA as far as a machine can tell, plus our own rules: 360 px wide and 44 px to tap. */
async function problems(page: Page) {
  await page.addScriptTag({ path: axe })
  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: { run(root: Document, options: object): Promise<AxeResult> } }).axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
    })
    const found = violations.flatMap(({ id, nodes }) => nodes.slice(0, 5).map((node) => `${id}: ${node.target.join(' ')} — ${node.failureSummary.split('\n').slice(1, 3).join(' ').trim()}`))
    // Fields are as wide as the phone's font makes them, so they have to be able to shrink.
    document.querySelectorAll('input').forEach((input) => input.setAttribute('size', '40'))
    if (document.documentElement.scrollWidth > window.innerWidth) found.push(`the page is ${document.documentElement.scrollWidth}px wide`)
    for (const element of document.querySelectorAll('a, button, input:not([type=hidden]), select, summary')) {
      const box = (element.closest('label') ?? element).getBoundingClientRect()
      const own = element.getBoundingClientRect()
      // A link in the middle of a sentence is as high as its line.
      const inText = element.tagName === 'A' && getComputedStyle(element).display === 'inline'
      if (own.width === 0 || inText || element.closest('.sr-only, [inert]')) continue
      if (Math.max(box.height, own.height) < 43.5 || Math.max(box.width, own.width) < 43.5) {
        found.push(`too small to tap: ${element.textContent?.trim() || element.getAttribute('aria-label') || element.outerHTML.slice(0, 80)} (${Math.round(own.width)}x${Math.round(own.height)})`)
      }
    }
    return found
  })
}

const settled = async (page: Page, path: string) => {
  await withoutBrowserCache(page)
  await page.goto(path)
  await page.waitForLoadState('networkidle')
}

const pages = ['', '/workouts', '/plans', '/exercises', '/progress', '/progress/body', '/history', '/my-plan', '/profile', '/credits', '/privacy', '/start', '/sign-in', '/sign-up', '/forgot-password', '/offline']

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
