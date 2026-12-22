import { expect, type Locator, type Page } from '@playwright/test'

/** The strip an iPhone keeps for the line that leads home. A tap there may leave the app instead. */
const HOME_BAR = 34

export async function withHomeBar(page: Page) {
  const chrome = await page.context().newCDPSession(page)
  await chrome.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: HOME_BAR } })
}

/** Scrolls to the end first, where the button is as low as it gets. */
export async function expectClearOfHomeBar(page: Page, button: Locator) {
  await expect(button).toBeVisible()
  await expect
    .poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      const { y, height } = (await button.boundingBox())!
      return y + height
    })
    // A scrolled page may stop within a pixel.
    .toBeLessThan(page.viewportSize()!.height - HOME_BAR + 1)
}
