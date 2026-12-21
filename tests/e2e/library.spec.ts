import { expect, test, type Page } from '@playwright/test'
import {
  hasSupabase,
  makeExercise,
  makePublishedExercise,
  makeWorkout,
  removeExercise,
  removeWorkout,
  type TestExercise,
} from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')

const tag = crypto.randomUUID().slice(0, 8)
const arms = { slug: `e2e-arms-${tag}`, uz: `Qoʻl kuchi ${tag}`, ru: `Сила рук ${tag}`, en: `Arm strength ${tag}` }
const legs = { slug: `e2e-legs-${tag}`, uz: `Oyoq ${tag}`, ru: `Ноги ${tag}`, en: `Legs ${tag}` }
const hidden = { slug: `e2e-hidden-${tag}`, uz: `Yashirin ${tag}`, ru: `Скрытая ${tag}`, en: `Hidden ${tag}` }
let curl: TestExercise & { slug: string }
let squat: TestExercise & { slug: string }
let draft: TestExercise

test.beforeAll(async () => {
  curl = await makePublishedExercise({ primary_muscles: ['biceps'], equipment: ['dumbbell'] })
  squat = await makePublishedExercise({ primary_muscles: ['quads'] })
  draft = await makeExercise()
  const titles = ({ uz, ru, en }: typeof arms) => ({ uz, ru, en })
  await makeWorkout({ slug: arms.slug, titles: titles(arms), body_area: 'upper', goal: 'build-muscle', items: [{ exercise: curl, seconds: 30 }] })
  await makeWorkout({
    slug: legs.slug,
    titles: titles(legs),
    body_area: 'lower',
    level: 'advanced',
    items: [
      { exercise: squat, seconds: 600, rest: 300 },
      { exercise: squat, seconds: 600 },
    ],
  })
  await makeWorkout({ slug: hidden.slug, titles: titles(hidden), items: [{ exercise: curl, seconds: 30 }], publish: false })
})
test.afterAll(async () => {
  await Promise.all([arms, legs, hidden].map(({ slug }) => removeWorkout(slug)))
  await Promise.all([curl, squat, draft].map((exercise) => removeExercise(exercise)))
})

const card = (page: Page, title: string) => page.getByRole('link', { name: new RegExp(title) })

async function filter(page: Page, label: string, option: string) {
  await page.goto('/en/workouts')
  await page.getByLabel(label).selectOption({ label: option })
  await page.getByRole('button', { name: 'Show' }).click()
  await expect(page.getByLabel(label)).toHaveValue(/.+/)
}

test("library filters by body area, level, length and equipment, and search finds qo'l", async ({ page }) => {
  await page.goto('/en/workouts')
  await expect(card(page, arms.en)).toBeVisible()
  await expect(card(page, legs.en)).toBeVisible()

  for (const [label, option, shown, gone] of [
    ['Body area', 'Upper body', arms, legs],
    ['Level', 'Advanced', legs, arms],
    ['Length', 'Over 20 min', legs, arms],
    ['Equipment', 'No equipment', legs, arms],
  ] as const) {
    await filter(page, label, option)
    await expect(card(page, shown.en), `${label}: ${option}`).toBeVisible()
    await expect(card(page, gone.en), `${label}: ${option}`).toHaveCount(0)
  }

  // Search covers the titles in every language, whatever language the page is in.
  await page.goto(`/en/workouts?q=${encodeURIComponent("qo'l")}`)
  await expect(card(page, arms.en)).toBeVisible()
  await expect(card(page, legs.en)).toHaveCount(0)
})

test('a workout page lists its exercises and leads to them', async ({ page }) => {
  await page.goto(`/en/workouts/${legs.slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(legs.en)
  await expect(page.getByText('About 25 min')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start' })).toBeVisible()
  await page.getByRole('link', { name: squat.name }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(squat.name)
})

test('exercise page teaches: figure, muscles, three cues, mistake and breathing', async ({ page }) => {
  await page.goto(`/en/exercises/${curl.slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(curl.name)
  await expect(page.getByRole('img', { name: curl.name })).toBeVisible()
  await expect(page.locator('[data-view="front"] svg')).toBeVisible()
  await expect(page.getByText('Main muscles: Biceps.')).toBeAttached()
  for (const text of ['One', 'Two', 'Three', 'Mistake', 'Breathe']) {
    await expect(page.getByText(text, { exact: true })).toBeVisible()
  }
  await expect(card(page, arms.en)).toBeVisible()
})

test('tapping a muscle on the map lists its exercises and workouts', async ({ page }) => {
  await page.goto('/en/exercises')
  await page.locator('[data-region="biceps-left"]').click()
  await expect(page).toHaveURL(/muscle=biceps/)
  await expect(page.getByRole('heading', { name: 'Exercises: Biceps' })).toBeVisible()
  await expect(page.getByRole('link', { name: curl.name })).toBeVisible()
  await expect(page.getByRole('link', { name: squat.name })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Workouts: Biceps' })).toBeVisible()
  await expect(card(page, arms.en)).toBeVisible()

  // The same choice without the drawing, for keyboards and screen readers.
  await page.getByRole('link', { name: 'Quads', exact: true }).click()
  await expect(page.getByRole('link', { name: squat.name })).toBeVisible()
})

test('drafts never appear on public pages', async ({ page }) => {
  await page.goto(`/en/workouts?q=${tag}`)
  await expect(card(page, arms.en)).toBeVisible()
  await expect(card(page, hidden.en)).toHaveCount(0)
  await page.goto(`/en/exercises?q=${encodeURIComponent(draft.name)}`)
  await expect(page.getByText('Nothing matches these filters.')).toBeVisible()
  for (const path of [`/en/workouts/${hidden.slug}`, `/en/exercises/${draft.name}`]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Page not found' }), path).toBeVisible()
  }
})
