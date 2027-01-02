import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import { withoutBrowserCache } from './supabase'

// axe-core comes with eslint-config-next, so it needs no package of its own here.
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

type AxeResult = { violations: { id: string; help: string; nodes: { target: string[]; failureSummary: string }[] }[] }

/** WCAG 2.1 A and AA as far as a machine can tell, plus our own rules: 360 px wide and 44 px to tap. */
export async function problems(page: Page) {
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

export const settled = async (page: Page, path: string) => {
  await withoutBrowserCache(page)
  await page.goto(path)
  await page.waitForLoadState('networkidle')
}
