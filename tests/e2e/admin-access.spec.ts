import { expect, test, type Page } from '@playwright/test'
import { hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'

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
  await page.getByRole('checkbox').check()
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
    await signIn(page, user, '/profile')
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

  test('switching accounts by clicking never shows the previous account', async ({ page }) => {
    // Next.js keeps recent pages hidden in memory, so only what is on screen counts.
    const shown = (text: string) => page.getByText(text).filter({ visible: true })
    const openProfile = () => page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Profile' }).click()
    await signIn(page, editor, '/en/profile')
    await page.getByRole('link', { name: 'Admin' }).click()
    await expect(page.getByTestId('admin-menu')).toBeVisible()
    await page.getByRole('link', { name: 'Back to the app' }).click()
    await openProfile()
    const home = page.getByRole('main').filter({ has: page.getByRole('heading', { name: 'Profile' }) })
    await expect(home.getByText(editor.email)).toBeVisible()
    await home.getByRole('button', { name: 'Sign out' }).click()
    await page.getByRole('link', { name: 'Sign in' }).filter({ visible: true }).click()
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Password').fill(user.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await openProfile()
    await expect(home.getByText(user.email)).toBeVisible()
    await expect(shown(editor.email)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0)
    // Nothing from the editor's visit may come back, not even through the Back button.
    for (let step = 0; step < 4; step += 1) {
      await page.goBack()
      await expect(shown(editor.email)).toHaveCount(0)
      await expect(page.getByTestId('admin-menu').filter({ visible: true })).toHaveCount(0)
    }
    expect(await page.locator('body').innerHTML()).not.toContain(editor.email)
  })

  test('editor opens /admin, then signs out', async ({ page }) => {
    await signIn(page, editor)
    await expect(page).toHaveURL(/\/admin/)
    await expect(adminMenu(page)).toBeVisible()
    const session = (await page.context().cookies()).filter(({ name }) => name.startsWith('sb-'))
    expect(session.length).toBeGreaterThan(0)
    expect(session.every(({ httpOnly }) => httpOnly), 'page scripts cannot read the session').toBe(true)
    await page.goto('/en/profile')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Sign in' }).filter({ visible: true })).toBeVisible()
    await page.goto('/en/admin')
    await expect(page).toHaveURL(/sign-in/)
  })

  test('a disabled person is out at once, and is told why when signing in', async ({ page }) => {
    const person = await makeUser('editor')
    try {
      await signIn(page, person, '/en/admin/lessons/new')
      await page.getByLabel('Address').fill(`e2e-${crypto.randomUUID()}`)
      const { error } = await service().from('account_flags').update({ disabled: true }).eq('user_id', person.id)
      expect(error).toBeNull()
      // The page they had open can save nothing any more.
      await page.getByRole('button', { name: 'Create' }).click()
      await expect(page.getByText('You are not allowed to do this. Try signing in again.')).toBeVisible()
      await page.goto('/en/profile')
      await expect(page.getByRole('link', { name: 'Sign in' }).filter({ visible: true })).toBeVisible()
      await signIn(page, person)
      await expect(page.getByTestId('form-message')).toHaveText('This account has been switched off.')
      await page.goto('/en/admin')
      await expect(page).toHaveURL(/sign-in/)
    } finally {
      await removeUser(person)
    }
  })
})
