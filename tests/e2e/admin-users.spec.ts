import { expect, test, type Page } from '@playwright/test'
import { addLogs, hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

let admin: TestUser, editor: TestUser, person: TestUser
// Found nowhere else, so seeing one on a page is a leak.
const kcal = 417.3
const weight = 83.25

test.beforeAll(async () => {
  ;[admin, editor, person] = await Promise.all([makeUser('admin'), makeUser('editor'), makeUser('user')])
  await addLogs(person, [
    { id: crypto.randomUUID(), localDate: '2026-12-02', durationSeconds: 600, kcal },
    { id: crypto.randomUUID(), localDate: '2026-12-05', durationSeconds: 1500, kcal },
  ])
  const db = service()
  await db.from('body_metrics').insert({ user_id: person.id, date: '2026-12-02', weight_kg: weight, edited_at: '2026-12-02T07:00:00Z' })
  await db.from('profiles').update({ goal: 'stay-fit', level: 'beginner', days_per_week: 3, equipment: ['dumbbell'] }).eq('id', person.id)
})
test.afterAll(() => Promise.all([removeUser(admin), removeUser(editor), removeUser(person)]))

const openPerson = async (page: Page) => {
  await signIn(page, admin, '/en/admin/users')
  await page.getByLabel('Email or name').fill(person.email.slice(4, 24).toUpperCase())
  await page.getByRole('button', { name: 'Show', exact: true }).click()
  await expect(page.getByTestId('user-count')).toHaveText('1 person')
  await page.getByRole('link', { name: person.email }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(person.email)
}
const lastEntry = async (table: string, row: string) =>
  (await service().from('audit_log').select('actor, action, before, after').eq('table_name', table).eq('row_id', row).order('id', { ascending: false }).limit(1).single()).data

test('an admin finds a person and sees their profile and workouts, but nothing about weight', async ({ page }) => {
  await openPerson(page)
  const main = page.getByRole('main')
  await expect(main.getByText('Stay fit')).toBeVisible()
  await expect(main.getByText('Dumbbells')).toBeVisible()
  const workouts = main.getByTestId('user-workout')
  await expect(workouts).toHaveCount(2)
  await expect(workouts.first()).toContainText('December 5, 2026')
  await expect(workouts.first()).toContainText('25 min')
  await expect(main.getByText('Weight, measurements and calories are private and never shown to staff.')).toBeVisible()
  const source = await page.content()
  for (const secret of [kcal, weight]) expect(source).not.toContain(String(secret))
})

test('an admin makes an editor, and the audit log has it', async ({ page }) => {
  await openPerson(page)
  await page.getByTestId('user-role').selectOption('editor')
  await page.getByRole('button', { name: 'Change role' }).click()
  await page.getByRole('button', { name: 'Yes, change it' }).click()
  await expect(page.getByTestId('user-message')).toHaveText('Saved.')
  expect(await lastEntry('user_roles', person.id)).toMatchObject({ actor: admin.id, action: 'update', before: { role: 'user' }, after: { role: 'editor' } })

  await page.getByTestId('user-role').selectOption('user')
  await page.getByRole('button', { name: 'Change role' }).click()
  await page.getByRole('button', { name: 'Yes, change it' }).click()
  await expect.poll(async () => (await lastEntry('user_roles', person.id))?.after).toMatchObject({ role: 'user' })
})

test('somebody else changed the role meanwhile: nothing is overwritten', async ({ page }) => {
  await openPerson(page)
  await service().from('user_roles').update({ role: 'editor' }).eq('user_id', person.id)
  await page.getByTestId('user-role').selectOption('admin')
  await page.getByRole('button', { name: 'Change role' }).click()
  await page.getByRole('button', { name: 'Yes, change it' }).click()
  await expect(page.getByTestId('user-message')).toContainText('Someone saved this after you opened it.')
  expect((await service().from('user_roles').select('role').eq('user_id', person.id).single()).data).toEqual({ role: 'editor' })
  await service().from('user_roles').update({ role: 'user' }).eq('user_id', person.id)
})

test('a disabled person is shut out until enabled again', async ({ page, browser }) => {
  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, person, '/en/profile')
  await expect(theirs.getByText(person.email)).toBeVisible()

  await openPerson(page)
  await page.getByRole('button', { name: 'Disable account' }).click()
  await page.getByRole('button', { name: 'Yes, disable' }).click()
  await expect(page.getByTestId('user-state').filter({ visible: true })).toHaveText('Disabled')
  await theirs.reload()
  await expect(theirs.getByText(person.email)).toHaveCount(0)

  await page.getByRole('button', { name: 'Enable account' }).click()
  await expect(page.getByTestId('user-state').filter({ visible: true })).toHaveText('Active')
  await theirs.reload()
  await expect(theirs.getByText(person.email)).toBeVisible()
  await theirs.context().close()
})

test('admins cannot change their own account', async ({ page }) => {
  await signIn(page, admin, `/en/admin/users/${admin.id}`)
  await expect(page.getByText('This is your own account. Only another admin can change it.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change role' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Disable account' })).toHaveCount(0)
})

test('the export is a spreadsheet of everybody, without calories or weight, and is logged', async ({ page }) => {
  await signIn(page, admin, '/en/admin/users')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Export CSV' }).click()])
  expect(file.suggestedFilename()).toMatch(/^treyner-users-\d{4}-\d{2}-\d{2}\.csv$/)
  const chunks: Buffer[] = []
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8')
  const row = text.split('\r\n').find((line) => line.includes(person.email))
  expect(row).toContain(',2,2026-12-05')
  for (const secret of [kcal, weight]) expect(text).not.toContain(String(secret))
  expect(await lastEntry('users', 'all')).toMatchObject({ actor: admin.id, action: 'export' })
})

test('an editor cannot open Users: not the list, a person, or the export', async ({ page }) => {
  await signIn(page, editor, '/en/admin/exercises')
  const menu = page.getByTestId('admin-menu')
  await expect(menu.getByRole('link', { name: 'Exercises' })).toBeVisible()
  for (const name of ['Users', 'Settings', 'Audit log']) await expect(menu.getByRole('link', { name })).toHaveCount(0)
  for (const path of ['/en/admin/users', `/en/admin/users/${person.id}`, '/en/admin/settings', '/en/admin/audit']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }), path).toHaveText('Page not found')
  }
  const file = await page.request.get('/en/admin/users/export')
  expect(file.status()).toBe(404)
  expect(await file.text()).not.toContain('@')
})
