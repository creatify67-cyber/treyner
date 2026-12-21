import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, test, type Page } from '@playwright/test'
import { apiAs, hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'
import { totp } from './totp'

test.skip(!hasSupabase, 'needs the development project keys')

let editor: TestUser, admin: TestUser, user: TestUser

test.beforeAll(async () => {
  ;[editor, admin, user] = await Promise.all([makeUser('editor'), makeUser('admin'), makeUser('user')])
})
test.afterAll(() => Promise.all([removeUser(editor), removeUser(admin), removeUser(user)]))

const adminMenu = (page: Page) => page.getByTestId('admin-menu')
const problem = (page: Page) => page.getByTestId('form-message')
const authenticators = async (who: TestUser) => (await service().auth.admin.mfa.listFactors({ userId: who.id })).data!.factors

test('with an authenticator, admin pages ask for its code; without one they open as before', async ({ page }) => {
  await signIn(page, editor, '/en/admin')
  await expect(adminMenu(page)).toBeVisible()
  await page.goto('/en/security')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign-in codes')
  await page.getByRole('button', { name: 'Add an authenticator' }).click()
  await expect(page.getByRole('img', { name: 'QR code' })).toBeVisible()
  const secret = await page.getByTestId('authenticator-key').innerText()

  const wrong = String((Number(totp(secret)) + 1) % 1_000_000).padStart(6, '0')
  await page.getByLabel('Code', { exact: true }).fill(wrong)
  await page.getByRole('button', { name: 'Confirm' }).click()
  await expect(problem(page)).toHaveText('That code is not right. Enter the newest one.')
  expect((await authenticators(editor)).filter((factor) => factor.status === 'verified')).toEqual([])
  await page.getByLabel('Code', { exact: true }).fill(totp(secret))
  await page.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByText(/^Authenticator added on/)).toHaveCount(1)
  await page.goto('/en/admin')
  await expect(adminMenu(page), 'adding it counts as giving a code').toBeVisible()

  // The next time, the password alone is not enough: not for the pages, and not for the database.
  await page.context().clearCookies()
  await signIn(page, editor, '/en/admin/workouts?from=mail')
  await expect(page).toHaveURL(/\/en\/sign-in\/code\?next=%2Fen%2Fadmin%2Fworkouts%3Ffrom%3Dmail$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enter your code')
  const thief = await apiAs(editor)
  const { data: drafts } = await thief.from('exercises').select('id').eq('status', 'draft').limit(1)
  expect(drafts).toEqual([])
  // Nor can the password alone add another authenticator, or take this one away.
  const [mine] = await authenticators(editor)
  expect((await thief.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'mine now' })).error?.code).toBe('insufficient_aal')
  expect((await thief.auth.mfa.unenroll({ factorId: mine.id })).error).not.toBeNull()
  expect((await authenticators(editor)).map((factor) => factor.id)).toEqual([mine.id])

  // A new password needs the code first, and comes back to where it was asked.
  await page.goto('/en/new-password')
  await page.getByLabel('New password').fill(crypto.randomUUID())
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(/\/en\/sign-in\/code\?next=%2Fen%2Fnew-password$/)

  // The app itself does not wait for the code.
  await page.goto('/en/profile')
  await expect(page.getByText(editor.email)).toBeVisible()
  await page.getByRole('link', { name: 'Admin' }).click()
  await page.getByLabel('Code', { exact: true }).fill(wrong)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(problem(page)).toHaveText('That code is not right. Enter the newest one.')
  await page.getByLabel('Code', { exact: true }).fill(totp(secret))
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(adminMenu(page)).toBeVisible()
  await expect(page).toHaveURL(/\/en\/admin/)

  // Taking it away brings back the old way in.
  await page.goto('/en/security')
  await page.getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Yes, remove' }).click()
  await expect(page.getByText('No authenticator yet.')).toBeVisible()
  expect(await authenticators(editor)).toEqual([])
  await page.context().clearCookies()
  await signIn(page, editor, '/en/admin')
  await expect(adminMenu(page)).toBeVisible()
})

test('when the phone is lost, the script removes the authenticator', async ({ page }) => {
  const client = await apiAs(admin)
  const added = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'lost phone' })
  if (added.error) throw added.error
  const confirmed = await client.auth.mfa.challengeAndVerify({ factorId: added.data.id, code: totp(added.data.totp.secret) })
  if (confirmed.error) throw confirmed.error
  await signIn(page, admin, '/en/admin')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enter your code')

  const { stdout } = await promisify(execFile)(process.execPath, ['scripts/reset-admin-code.ts'], {
    env: { ...process.env, FIRST_ADMIN_EMAIL: admin.email },
  })
  expect(stdout).toContain('1 authenticator removed')
  await page.goto('/en/admin')
  await expect(adminMenu(page)).toBeVisible()
})

test('people who are not staff have no use for it', async ({ page }) => {
  await signIn(page, user, '/en/security')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
  await page.goto('/en/sign-in/code?next=/en/profile')
  await expect(page).toHaveURL(/\/en\/profile$/)
})

test('both pages ask signed-out visitors to sign in first', async ({ page }) => {
  await page.goto('/en/security')
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fsecurity$/)
  await page.goto('/en/sign-in/code?next=/en/admin')
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fadmin$/)
})
