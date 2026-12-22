import { expect, test, type Page } from '@playwright/test'
import { expectClearOfHomeBar, withHomeBar } from './home-bar'

const html = (page: Page) => page.locator('html')

test('switcher changes language and survives reload', async ({ page }) => {
  await page.goto('/profile')
  await expect(html(page)).toHaveAttribute('lang', 'uz')
  await page.getByTestId('language-switcher').selectOption('ru')
  await expect(page).toHaveURL(/\/ru\/profile$/)
  await page.reload()
  await expect(html(page)).toHaveAttribute('lang', 'ru')
})

test('switching back to Uzbek removes the prefix', async ({ page }) => {
  await page.goto('/en/profile')
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await page.getByTestId('language-switcher').selectOption('uz')
  await expect(html(page)).toHaveAttribute('lang', 'uz')
  expect(new URL(page.url()).pathname).toBe('/profile')
})

test('dark mode survives reload', async ({ page }) => {
  await page.goto('/profile')
  await expect(html(page)).not.toHaveClass(/dark/)
  await page.getByTestId('theme-toggle').selectOption('dark')
  await expect(html(page)).toHaveClass(/dark/)
  await page.reload()
  await expect(html(page)).toHaveClass(/dark/)
  await expect(page.getByTestId('theme-toggle')).toHaveValue('dark')
})

test('a new language loads the page afresh, so an iPhone installs the app in that language', async ({ page }) => {
  // Safari keeps the manifest a page came with, whatever the page names later.
  await page.goto('/ru/profile')
  await page.evaluate(() => Object.assign(window, { before: true }))
  await page.getByTestId('language-switcher').selectOption('uz')
  await expect(page).toHaveURL(/:\d+\/profile$/)
  await expect(html(page)).toHaveAttribute('lang', 'uz')
  expect(await page.evaluate(() => 'before' in window)).toBe(false)
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/uz/manifest.webmanifest')
  // The choice stays for the next visit too.
  await page.goto('/')
  await expect(html(page)).toHaveAttribute('lang', 'uz')
})

test("the phone's own controls follow a theme chosen here", async ({ page }) => {
  // Otherwise the arrows of a choice are black on dark blue.
  const controls = () => html(page).evaluate((root) => getComputedStyle(root).colorScheme)
  await page.goto('/profile')
  expect(await controls()).toBe('light')
  await page.getByTestId('theme-toggle').selectOption('dark')
  await expect.poll(controls).toBe('dark')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.getByTestId('theme-toggle').selectOption('light')
  await expect.poll(controls).toBe('light')
})

test('dark mode survives a language change', async ({ page }) => {
  await page.goto('/profile')
  await page.getByTestId('theme-toggle').selectOption('dark')
  await page.getByTestId('language-switcher').selectOption('en')
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(html(page)).toHaveClass(/dark/)
})

test('system theme follows the device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(html(page)).toHaveClass(/dark/)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html(page)).not.toHaveClass(/dark/)
})

test('dark mode stays when the language changes on a page without the theme choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/start')
  await expect(html(page)).toHaveClass(/dark/)
  await page.getByTestId('language-switcher').selectOption('en')
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(html(page)).toHaveClass(/dark/)
})

test('unknown page is a 404 in the current language', async ({ page }) => {
  const response = await page.goto('/ru/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(html(page)).toHaveAttribute('lang', 'ru')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Страница не найдена')
})

test('the date of a weigh-in gives up the native shape, which on an iPhone is wider than its place', async ({ page }) => {
  await page.goto('/en/progress/body')
  const date = page.getByLabel('Date')
  await expect(date).toHaveCSS('appearance', 'none')
  await expect(date).toHaveCSS('min-width', '0px')
})

test("the questions keep their button clear of an iPhone's home bar", async ({ page }) => {
  await withHomeBar(page)
  await page.goto('/en/start')
  await expectClearOfHomeBar(page, page.getByRole('button', { name: 'Next', exact: true }))
})

for (const path of ['/', '/ru', '/en', '/start', '/ru/profile', '/plans']) {
  test(`${path} fits a 360 px screen`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}

for (const [browser, expected] of [['ru-RU', 'ru'], ['de-DE', 'uz']]) {
  test(`first visit from a ${browser} browser opens in ${expected}`, async ({ browser: b }) => {
    const context = await b.newContext({ locale: browser })
    const page = await context.newPage()
    await page.goto('/')
    await expect(html(page)).toHaveAttribute('lang', expected)
    await context.close()
  })
}

test('credits page shows the link RepDB requires', async ({ page }) => {
  await page.goto('/ru/profile')
  await page.getByRole('link', { name: 'Благодарности' }).click()
  await expect(page).toHaveURL(/\/ru\/credits$/)
  const link = page.getByRole('link', { name: 'Exercise data by RepDB (repdb.co)' })
  await expect(link).toHaveAttribute('href', 'https://repdb.co')
})
