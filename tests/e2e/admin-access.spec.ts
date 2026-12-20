import { expect, test, type Page } from '@playwright/test'
import { hasSupabase, makeUser, removeUser, signIn, type TestUser } from './supabase'

const adminMenu = (page: Page) => page.getByTestId('admin-menu')

test('signed-out visitor to /admin lands on sign-in and keeps the address', async ({ page }) => {
  await page.goto('/ru/admin')
  await expect(page).toHaveURL(/\/ru\/sign-in\?next=%2Fru%2Fadmin$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Вход')
})

test('short passwords are stopped before anything is sent', async ({ page }) => {
  await page.goto('/en/sign-up')
  await page.getByLabel('Email').fill('someone@example.com')
  await page.getByLabel('Password').fill('short')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByLabel('Password')).toBeFocused()
  await expect(page.getByTestId('form-message')).toHaveCount(0)
})

test.describe('with accounts', () => {
  test.skip(!hasSupabase, 'needs the development project keys')
  let user: TestUser, editor: TestUser

  test.beforeAll(async () => {
    user = await makeUser('user')
    editor = await makeUser('editor')
  })
  test.afterAll(async () => {
    await removeUser(user)
    await removeUser(editor)
  })

  test('wrong password is explained and the email is kept', async ({ page }) => {
    await signIn(page, { ...user, password: 'not-the-password' })
    await expect(page.getByTestId('form-message')).toHaveText('Wrong email or password.')
    await expect(page.getByLabel('Email')).toHaveValue(user.email)
  })

  test('an email link opened in another browser explains what to do', async ({ page }) => {
    await page.goto('/auth/callback?code=from-another-browser&next=/admin')
    await expect(page).toHaveURL(/sign-in\?link=other-browser$/)
    await expect(page.getByTestId('form-message')).toContainText('u tasdiqlandi')
    await page.goto('/auth/callback?error_code=otp_expired')
    await expect(page.getByTestId('form-message')).toContainText('Havola eskirgan')
  })

  test('normal user sees "not found" on /admin, /ru/admin and /en/admin', async ({ page }) => {
    await signIn(page, user, '/')
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    // Forget the language chosen while signing in, so /admin opens in Uzbek.
    await page.context().clearCookies({ name: 'NEXT_LOCALE' })
    for (const [path, title] of [
      ['/admin', 'Sahifa topilmadi'],
      ['/ru/admin', 'Страница не найдена'],
      ['/en/admin', 'Page not found'],
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(adminMenu(page)).toHaveCount(0)
    }
  })

  test('editor opens /admin, then signs out', async ({ page }) => {
    await signIn(page, editor)
    await expect(page).toHaveURL(/\/admin/)
    await expect(adminMenu(page)).toBeVisible()
    const session = (await page.context().cookies()).filter(({ name }) => name.startsWith('sb-'))
    expect(session.length).toBeGreaterThan(0)
    expect(session.every(({ httpOnly }) => httpOnly), 'page scripts cannot read the session').toBe(true)
    await page.goto('/en')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await page.goto('/en/admin')
    await expect(page).toHaveURL(/sign-in/)
  })
})
