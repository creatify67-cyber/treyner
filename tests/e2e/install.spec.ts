import { expect, test, type Page } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

const manifestOf = async (page: Page, path: string) => {
  await page.goto(path)
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const response = await page.request.get(href!)
  expect(response.headers()['content-type']).toContain('application/manifest+json')
  return response.json()
}

test('each language has its own manifest for the same app, with icons that load', async ({ page }) => {
  const uz = await manifestOf(page, '/')
  const ru = await manifestOf(page, '/ru')
  const en = await manifestOf(page, '/en')
  expect([uz, ru, en].map(({ id, lang, start_url, display }) => [id, lang, start_url, display])).toEqual([
    ['/', 'uz', '/?app=uz', 'standalone'],
    ['/', 'ru', '/?app=ru', 'standalone'],
    ['/', 'en', '/?app=en', 'standalone'],
  ])
  expect(new Set([uz, ru, en].map(({ description }) => description)).size).toBe(3)
  for (const { src } of en.icons) expect((await page.request.get(src)).headers()['content-type']).toBe('image/png')
  expect(en.icons.some(({ purpose }: { purpose: string }) => purpose === 'maskable')).toBe(true)
})

test.describe('on a phone in English', () => {
  test.use({ locale: 'en-US' })
  test('the app starts in the language it was installed in, and later in the one chosen inside it', async ({ page, context }) => {
    const lang = (value: string) => expect(page.locator('html')).toHaveAttribute('lang', value)
    // On an iPhone the app has cookies of its own, so at first nothing is known but this address.
    await page.goto('/?app=uz')
    await lang('uz')
    await page.goto('/profile')
    await lang('uz')
    await page.getByTestId('language-switcher').selectOption('ru')
    await lang('ru')
    await page.goto('/?app=uz')
    await lang('ru')
    // Closing the app does not forget it.
    expect((await context.cookies()).find(({ name }) => name === 'NEXT_LOCALE')?.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 60 * 60)
    await page.goto('/?app=nonsense')
    await lang('ru')
  })
})

test('Chrome finds nothing that stops installing', async ({ page, context }) => {
  await page.goto('/en')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const chrome = await context.newCDPSession(page)
  const { installabilityErrors } = await chrome.send('Page.getInstallabilityErrors')
  // Test windows are private windows, where Chrome never installs; nothing else may be wrong.
  expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== 'in-incognito')).toEqual([])
})

/** Chrome's own question, held back by the page until somebody taps Install. */
const offer = (page: Page) =>
  page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => void (document.documentElement.dataset.asked = 'yes'),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(event)
    return event.defaultPrevented
  })

/** One finished workout of a guest, as the player saves it. */
const finishWorkout = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('treyner')
        opening.onerror = () => reject(opening.error)
        opening.onsuccess = () => {
          const day = new Date().toLocaleDateString('sv')
          const adding = opening.result.transaction('logs', 'readwrite')
          adding.objectStore('logs').put({ id: crypto.randomUUID(), workoutId: null, title: 'x', startedAt: new Date().toISOString(), localDate: day, durationSeconds: 60, kcal: 5, exercises: [], owner: 'guest', synced: false, muscles: [] })
          adding.oncomplete = () => {
            opening.result.close()
            resolve()
          }
        }
      }),
  )

const card = (page: Page) => page.getByRole('region', { name: 'Keep TREYNER on your phone' })

test('the card waits for a first finished workout, and does not come back once closed', async ({ page }) => {
  await page.goto('/en')
  await expect(page.getByText('This week')).toBeVisible()
  expect(await offer(page)).toBe(true)
  await expect(card(page)).toHaveCount(0)

  await finishWorkout(page)
  await page.reload()
  await expect(page.getByText('This week')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
  await offer(page)
  await expect(card(page)).toBeVisible()
  await card(page).getByRole('button', { name: 'Close' }).click()
  await expect(card(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('This week')).toBeVisible()
  await offer(page)
  await expect(card(page)).toHaveCount(0)
})

test('Profile installs the app with one tap where the browser allows it', async ({ page }) => {
  await page.goto('/en/profile')
  const section = page.getByRole('region', { name: 'App on your phone' })
  await expect(section.getByText("Open your browser's menu")).toBeVisible()
  await offer(page)
  await section.getByRole('button', { name: 'Install' }).click()
  await expect(page.locator('html[data-asked="yes"]')).toHaveCount(1)
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(section).toHaveCount(0)
})

test.describe('on an iPhone', () => {
  test.use({
    locale: 'ru-RU',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  })
  test('Profile explains the steps with the words the phone uses', async ({ page }) => {
    await page.goto('/ru/profile')
    const steps = page.getByRole('region', { name: 'Приложение на телефоне' }).getByRole('listitem')
    await expect(steps).toHaveCount(3)
    // iOS 18 shows Share itself, iOS 26 hides it under •••, iOS 27 under ≡ beside the address.
    await expect(steps.nth(0)).toContainText('Поделиться')
    await expect(steps.nth(0)).toContainText('≡')
    await expect(steps.nth(0)).toContainText('•••')
    // iOS 27 shows this one only after the arrow at the end of the row.
    await expect(steps.nth(1)).toContainText('На экран «Домой»')
    await expect(steps.nth(1)).toContainText('⌄')
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /apple-180\.png/)
  })
})
