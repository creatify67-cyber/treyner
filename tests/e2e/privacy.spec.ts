import { expect, test } from '@playwright/test'
import { addLogs, hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'

test('nobody signs up without agreeing, and the policy is one tap away', async ({ page }) => {
  await page.goto('/en/sign-up')
  await page.getByLabel('Email').fill('someone@example.com')
  await page.getByLabel('Password').fill('long enough')
  const posts: string[] = []
  page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('checkbox')).toBeFocused()
  expect(posts).toEqual([])
  // Also when somebody goes around the browser's own check.
  await page.getByRole('checkbox').evaluate((box: HTMLInputElement) => (box.required = false))
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByTestId('form-message')).toHaveText('Tick the box to agree before you go on.')
  await expect(page.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/en/privacy')
})

test('other sites cannot show the app inside their pages', async ({ request }) => {
  for (const path of ['/en', '/admin', '/sw.js']) {
    const headers = (await request.get(path, { maxRedirects: 0 })).headers()
    expect(headers['x-frame-options'], path).toBe('DENY')
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'")
    expect(headers['x-content-type-options'], path).toBe('nosniff')
  }
})

test.describe('with accounts', () => {
  test.skip(!hasSupabase, 'needs the development project keys')
  let user: TestUser, editor: TestUser
  test.beforeAll(async () => {
    ;[user, editor] = await Promise.all([makeUser('user'), makeUser('editor')])
    await addLogs(user, [{ id: crypto.randomUUID(), localDate: '2026-12-20', durationSeconds: 60, kcal: 5 }])
  })
  test.afterAll(() => Promise.all([removeUser(user), removeUser(editor)]))

  test('somebody deletes their account, after being asked once more', async ({ page }) => {
    await signIn(page, user, '/en/profile')
    await page.getByRole('button', { name: 'Delete account' }).click()
    await page.getByRole('button', { name: 'Keep it' }).click()
    await page.getByRole('button', { name: 'Delete account' }).click()
    await page.getByRole('button', { name: 'Yes, delete everything' }).click()
    await expect(page).toHaveURL(/\/en$/)
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    expect((await service().auth.admin.getUserById(user.id)).data.user).toBeNull()
    expect((await service().from('workout_logs').select('id').eq('user_id', user.id)).data).toEqual([])
  })

  test('staff are told to give up their role first', async ({ page }) => {
    await signIn(page, editor, '/en/profile')
    await page.getByRole('button', { name: 'Delete account' }).click()
    await page.getByRole('button', { name: 'Yes, delete everything' }).click()
    await expect(page.getByText('This account can manage the app.')).toBeVisible()
  })
})
