import { expect, test, type Page } from '@playwright/test'
import { problems, settled } from './looks'
import { hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'
import { giveCode, useBot } from './telegram'

// Every new screen of signing in, in each language, on a phone 360 px wide.
// LOOKS=folder also keeps pictures of them.
test.skip(!hasSupabase, 'needs the local copy of Supabase')
test.describe.configure({ mode: 'parallel' })

const languages = [
  ['uz', '', 'light'],
  ['ru', '/ru', 'dark'],
  ['en', '/en', 'light'],
] as const
const instagram = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22G86 Instagram 400.0.0 (iPhone15,2)'

const BACK = 'http://localhost:8799/api/treyner/callback'
let app: { id: string; name: string }
const people: TestUser[] = []
const made: string[] = []

test.beforeAll(async () => {
  const { data, error } = await service().auth.admin.oauth.createClient({ client_name: 'Three Stops', redirect_uris: [BACK] })
  if (error) throw error
  app = { id: data.client_id, name: data.client_name }
})
test.afterAll(async () => {
  await Promise.all(people.map(removeUser))
  for (const id of made) await service().auth.admin.deleteUser(id)
  if (app) await service().auth.admin.oauth.deleteClient(app.id)
})

for (const [language, prefix, scheme] of languages) {
  test.describe(`${language}, ${scheme}`, () => {
    test.use({ colorScheme: scheme })
    const check = async (page: Page, name: string) => {
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      if (process.env.LOOKS) await page.screenshot({ path: `${process.env.LOOKS}/${language}-${name}.png`, fullPage: true })
      // Asked again for a moment: after a form is sent, the page is briefly between two versions of itself.
      await expect.poll(() => problems(page), { message: name }).toEqual([])
    }
    /** Signed in by way of the English page, then looking at the page in the language of the test. */
    const open = async (page: Page, who: TestUser, path: string) => {
      await signIn(page, who, '/en/privacy')
      await page.waitForURL(/privacy|welcome/)
      // Otherwise the address without a language, which is Uzbek, would go on in English.
      await page.context().clearCookies({ name: 'NEXT_LOCALE' })
      await settled(page, `${prefix}${path}`)
    }

    test('signing in', async ({ page }) => {
      await settled(page, `${prefix}/sign-in?link=cancelled`)
      await check(page, 'sign-in')
    })

    test('a code from the bot', async ({ page }) => {
      await page.goto(`${prefix}/sign-in`)
      await page.locator('form:has(input[value=telegram]) button').click()
      await page.waitForURL(/telegram/)
      await settled(page, `${prefix}/sign-in/telegram`)
      await giveCode(page, '000000')
      await expect(page.getByTestId('form-message')).toBeVisible()
      await check(page, 'telegram')
    })

    test('a code for a new password', async ({ page }) => {
      await settled(page, `${prefix}/forgot-password`)
      await page.locator('input[type=email]').fill('someone@example.com')
      await page.locator('button[type=submit]').click()
      await expect(page.locator('input[name=code]')).toBeVisible()
      await check(page, 'reset-code')
    })

    test.describe('inside Instagram', () => {
      test.use({ userAgent: instagram })
      test('signing in', async ({ page }) => {
        await settled(page, `${prefix}/sign-in`)
        await expect(page.getByTestId('open-outside')).toBeVisible()
        await check(page, 'sign-in-instagram')
      })
    })

    test('the question, the first time and after a change', async ({ page }) => {
      const [fresh, old] = [await makeUser('user', null), await makeUser('user', '2026-12-27')]
      people.push(fresh, old)
      await open(page, fresh, '/welcome')
      await check(page, 'welcome')
      await page.context().clearCookies()
      await open(page, old, '/welcome')
      await check(page, 'welcome-again')
    })

    test('the Allow screen, and Profile after it', async ({ page }) => {
      const user = await makeUser('user')
      people.push(user)
      await open(page, user, '/profile')
      await page.route(`${BACK}**`, (route) => route.fulfill({ body: 'Back' }))
      const query = new URLSearchParams({ response_type: 'code', client_id: app.id, redirect_uri: BACK, scope: 'openid profile', state: 'x', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256' })
      await page.goto(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/oauth/authorize?${query}`)
      await expect(page.locator('button[value=share]')).toBeVisible()
      await page.waitForLoadState('networkidle')
      await check(page, 'allow')
      await page.locator('button[value=share]').click()
      await page.waitForURL(`${BACK}**`)
      await settled(page, `${prefix}/profile?ways=taken`)
      await expect(page.getByTestId('connected-app')).toBeVisible()
      await check(page, 'profile')
    })

    test('staff without an email are told what to do', async ({ page }) => {
      const number = String(Math.floor(1e9 + Math.random() * 1e9))
      await page.goto(`${prefix}/sign-in`)
      await page.locator('form:has(input[value=telegram]) button').click()
      await useBot(page, { number, name: `Looks ${number}` })
      await page.waitForURL(/welcome/)
      const { data } = await service().auth.admin.listUsers({ perPage: 1000 })
      const { id } = data.users.find((user) => user.user_metadata.name === `Looks ${number}`)!
      made.push(id)
      await page.locator('main button').first().click()
      await page.waitForURL((url) => !url.pathname.includes('welcome'))
      await service().from('user_roles').update({ role: 'editor' }).eq('user_id', id)
      await settled(page, `${prefix}/security`)
      await expect(page.locator('main a[href$="/profile"]')).toBeVisible()
      await check(page, 'security-no-email')
    })
  })
}
