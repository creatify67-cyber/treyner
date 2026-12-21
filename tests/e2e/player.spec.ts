import { expect, test, type Page } from '@playwright/test'
import { hasSupabase, makePublishedExercise, makeWorkout, removeExercise, removeWorkout, type TestExercise } from './supabase'
import { expectClearOfHomeBar, withHomeBar } from './home-bar'

test.skip(!hasSupabase, 'needs the development project keys')

const slug = `e2e-play-${crypto.randomUUID().slice(0, 8)}`
let plank: TestExercise
let squat: TestExercise

test.beforeAll(async () => {
  plank = await makePublishedExercise({ tempo: { down: 2, hold: 1, up: 2 }, primary_muscles: ['abs'], met: 4 })
  squat = await makePublishedExercise({ primary_muscles: ['quads'], met: 5 })
  await makeWorkout({
    slug,
    titles: { uz: `Sinov ${slug}`, ru: `Тест ${slug}`, en: `Test ${slug}` },
    items: [
      { exercise: plank, seconds: 10, rest: 5 },
      { exercise: squat, reps: 5, rest: 0 },
    ],
  })
})
test.afterAll(async () => {
  await removeWorkout(slug)
  await Promise.all([plank, squat].map((exercise) => removeExercise(exercise)))
})

const countdown = (page: Page) => page.getByTestId('countdown')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function open(page: Page) {
  await page.clock.install({ time: new Date('2026-12-21T08:00:00') })
  await page.goto(`/en/workouts/${slug}/play`)
  await expect(button(page, 'Start')).toBeEnabled()
  // From here time moves only when the test says so.
  await page.clock.pauseAt(new Date('2026-12-21T08:01:00'))
  await button(page, 'Start').click()
  await expect(page.getByRole('heading', { name: 'Get ready' })).toBeVisible()
}

/** First meetings show the learn card; this answers it. */
async function gotIt(page: Page, exercise: TestExercise) {
  await expect(page.getByRole('dialog', { name: `New exercise: ${exercise.name}` })).toBeVisible()
  await button(page, 'Got it').click()
}

test('player: countdown, done for reps, rest with +20 s, pause, skip and back', async ({ page }) => {
  await open(page)
  await expect(countdown(page)).toHaveText('0:05')
  await page.clock.runFor(5_000)
  await gotIt(page, plank)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plank.name)
  await expect(countdown(page)).toHaveText('0:10')

  await button(page, 'Pause').click()
  await page.clock.runFor(4_000)
  await expect(countdown(page)).toHaveText('0:10')
  await button(page, 'Resume').click()
  await page.clock.runFor(10_000)

  await expect(page.getByRole('heading', { name: 'Rest' })).toBeVisible()
  await expect(countdown(page)).toHaveText('0:05')
  await button(page, '+20 s').click()
  await expect(countdown(page)).toHaveText('0:25')
  await expect(page.getByText(`Next: ${squat.name}`)).toBeVisible()
  await button(page, 'Skip rest').click()

  await gotIt(page, squat)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(squat.name)
  await expect(page.getByTestId('target')).toHaveText('5 reps')
  await button(page, 'Previous exercise').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plank.name)
  await button(page, 'Skip').click()
  await button(page, 'Skip rest').click()
  await button(page, 'Done').click()
  await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
})

const seenOnPhone = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<IDBValidKey[]>((resolve, reject) => {
        const opening = indexedDB.open('treyner')
        opening.onerror = () => reject(opening.error)
        opening.onsuccess = () => {
          const keys = opening.result.transaction('seen').objectStore('seen').getAllKeys()
          keys.onsuccess = () => {
            opening.result.close()
            resolve(keys.result)
          }
        }
      }),
  )

test('a first-time exercise shows its learn card first; the second time it does not', async ({ page }) => {
  await open(page)
  await page.clock.runFor(5_000)
  const card = page.getByRole('dialog', { name: `New exercise: ${plank.name}` })
  await expect(card).toBeVisible()
  await expect(card.getByText('One', { exact: true })).toBeVisible()
  await expect(card.getByText('Mistake', { exact: true })).toBeVisible()
  await button(page, 'Got it').click()
  await expect(card).toHaveCount(0)

  // The phone needs a few milliseconds to note it; a script can reload faster than that.
  await expect.poll(() => seenOnPhone(page)).toContain(plank.id)
  // Leaving mid-workout asks first; the reload is allowed here. Time runs while the page loads.
  page.once('dialog', (dialog) => void dialog.accept())
  await page.clock.resume()
  await page.reload()
  await expect(button(page, 'Start')).toBeEnabled()
  await page.clock.pauseAt(new Date('2026-12-21T09:00:00'))
  await button(page, 'Start').click()
  await page.clock.runFor(5_000)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plank.name)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('captions follow the movement and the main muscles pulse during the effort', async ({ page }) => {
  await open(page)
  await page.clock.runFor(5_000)
  await gotIt(page, plank)
  const caption = page.getByTestId('caption')
  await page.clock.runFor(500)
  await expect(caption).toHaveText('Down')
  await page.clock.runFor(2_000)
  await expect(caption).toHaveText('Hold')
  await page.clock.runFor(1_000)
  await expect(caption).toHaveText('Up')
  await expect(page.locator('.muscle-pulse')).toHaveCount(1)
  await button(page, 'Pause').click()
  await expect(page.locator('.muscle-pulse')).toHaveCount(0)
})

test('finish screen shows time, calories and a map of the muscles trained', async ({ page }) => {
  await open(page)
  await page.clock.runFor(5_000)
  await gotIt(page, plank)
  await page.clock.runFor(15_000)
  await gotIt(page, squat)
  await page.clock.runFor(20_000)
  await button(page, 'Done').click()

  await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
  // Get ready 5 s, plank 10 s, rest 5 s, squats 20 s.
  await expect(page.getByTestId('total-time')).toHaveText('0:40')
  await expect(page.getByTestId('total-kcal')).toHaveText(/^\d+(\.\d)? kcal$/)
  await expect(page.getByTestId('exercises-done')).toHaveText('2 / 2')
  await expect(page.locator('[data-region="abs-upper-left"][data-main]')).toHaveCount(1)
  await expect(page.locator('[data-region="quads-left"][data-main]')).toHaveCount(1)
})

test('the player fits a 360 px screen and every button is at least 44 px', async ({ page }) => {
  await open(page)
  const check = async (where: string) => {
    const problems = await page.evaluate(() => {
      const found: string[] = []
      if (document.documentElement.scrollWidth > window.innerWidth) found.push(`page is ${document.documentElement.scrollWidth}px wide`)
      for (const element of document.querySelectorAll('main button, main a')) {
        const box = element.getBoundingClientRect()
        if (box.width === 0) continue
        if (box.width < 44 || box.height < 44) found.push(`${element.textContent || element.getAttribute('aria-label')}: ${box.width}x${box.height}`)
      }
      return found
    })
    expect(problems, where).toEqual([])
  }
  await check('get ready')
  await page.clock.runFor(5_000)
  await gotIt(page, plank)
  await check('exercise')
  await page.clock.runFor(10_000)
  await check('rest')
})

test("the player's buttons stay clear of an iPhone's home bar", async ({ page }) => {
  // Low enough for the last button of an exercise to reach the end of the screen.
  await page.setViewportSize({ width: 360, height: 640 })
  await withHomeBar(page)
  await page.goto(`/en/workouts/${slug}/play`)
  await expectClearOfHomeBar(page, button(page, 'Start'))
  await button(page, 'Start').click()
  await expectClearOfHomeBar(page, button(page, 'Start now'))
  await button(page, 'Start now').click()
  await expectClearOfHomeBar(page, button(page, 'Got it'))
  await button(page, 'Got it').click()
  await expectClearOfHomeBar(page, button(page, 'Done'))
  await button(page, 'Done').click()
  await button(page, 'Skip rest').click()
  await button(page, 'Got it').click()
  await button(page, 'Done').click()
  await expectClearOfHomeBar(page, page.getByRole('link', { name: 'Back to workouts' }))
})

test('a workout starts fresh again after finishing it and after leaving it', async ({ page }) => {
  const again = async () => {
    await page.getByRole('link', { name: 'Start', exact: true }).click()
    await expect(button(page, 'Start')).toBeEnabled()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.goto(`/en/workouts/${slug}`)
  await again()

  await button(page, 'Start').click()
  await button(page, 'Start now').click()
  await button(page, 'Got it').click()
  await button(page, 'Done').click()
  await button(page, 'Skip rest').click()
  await button(page, 'Got it').click()
  await button(page, 'Done').click()
  await expect(page.getByRole('heading', { name: 'Well done! Workout finished' })).toBeVisible()
  await page.goBack()
  await again()

  await button(page, 'Start').click()
  await button(page, 'Leave').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click()
  await expect(page).toHaveURL(new RegExp(`/workouts/${slug}$`))
  await again()
})

test("the phone's back button pauses the workout, and coming back continues it", async ({ page }) => {
  await page.clock.install()
  await page.goto(`/en/workouts/${slug}`)
  await page.getByRole('link', { name: 'Start', exact: true }).click()
  await expect(button(page, 'Start')).toBeEnabled()
  await button(page, 'Start').click()
  await button(page, 'Start now').click()
  await button(page, 'Got it').click()
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toBeVisible()
  await page.clock.runFor(120_000)
  await page.getByRole('link', { name: 'Start', exact: true }).click()
  await expect(button(page, 'Resume')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plank.name)
})
