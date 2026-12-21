import { expect, test, type Page } from '@playwright/test'
import { hasSupabase, makeUser, removeUser, service, signIn, type TestUser } from './supabase'

test.skip(!hasSupabase, 'needs the development project keys')
test.use({ viewport: { width: 1280, height: 800 } })

const run = crypto.randomUUID().slice(0, 8)
const made: string[] = []
let editor: TestUser, member: TestUser

test.beforeAll(async () => {
  ;[editor, member] = await Promise.all([makeUser('editor'), makeUser('user')])
})
test.afterAll(async () => {
  if (made.length > 0) await service().from('announcements').delete().in('id', made)
  await Promise.all([removeUser(editor), removeUser(member)])
})

const panel = (page: Page) => page.getByRole('tabpanel')
const save = async (page: Page, button = 'Save') => {
  await panel(page).getByRole('button', { name: button, exact: true }).click()
  await expect(panel(page).getByTestId('save-message')).toHaveText('Saved.')
}
const state = (page: Page) => page.getByTestId('announcement-state').filter({ visible: true })

async function startOne(page: Page) {
  await signIn(page, editor, '/en/admin/announcements')
  await page.getByRole('button', { name: 'New announcement' }).click()
  await expect(page).toHaveURL(/\/admin\/announcements\/[0-9a-f-]{36}$/)
  made.push(page.url().split('/').at(-1)!)
}

test('an editor writes to members, for later and then for now; a member reads it once', async ({ page, browser }) => {
  await startOne(page)
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await panel(page).getByLabel('Who sees it').selectOption('members')
  await panel(page).getByLabel('From').fill('2090-01-01T09:00')
  await save(page)
  for (const [tab, title] of [['Uzbek', `Yangilik ${run}`], ['Russian', `Новость ${run}`], ['English', `News ${run}`]]) {
    await page.getByRole('tab', { name: tab, exact: true }).click()
    await panel(page).getByLabel('Title').fill(title)
    await panel(page).getByLabel('Text').fill(`Text of ${title}`)
    await save(page, 'Save as reviewed')
  }
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(state(page)).toHaveText('Scheduled')

  const theirs = await (await browser.newContext()).newPage()
  const banner = theirs.getByText(run, { exact: false })
  const homeReady = () => expect(theirs.getByRole('list', { name: 'This week' }).or(theirs.getByText('Get a plan made for you')).first()).toBeVisible()
  await signIn(theirs, member, '/en')
  await homeReady()
  await expect(banner).toHaveCount(0)

  await page.getByRole('tab', { name: 'Details' }).click()
  await panel(page).getByLabel('From').fill('2026-12-01T09:00')
  await save(page)
  await expect(state(page)).toHaveText('Showing')
  await theirs.reload()
  await expect(theirs.getByText(`News ${run}`, { exact: true })).toBeVisible()
  await expect(theirs.getByText(`Text of News ${run}`)).toBeVisible()
  await theirs.goto('/ru')
  await expect(theirs.getByText(`Новость ${run}`, { exact: true })).toBeVisible()

  // Somebody without an account is not a member.
  const guest = await (await browser.newContext()).newPage()
  await guest.goto('/en')
  await expect(guest.getByText('Get a plan made for you')).toBeVisible()
  await expect(guest.getByText(run)).toHaveCount(0)

  await theirs.getByRole('button', { name: `Закрыть: Новость ${run}` }).click()
  await expect(banner).toHaveCount(0)
  await theirs.goto('/en')
  await homeReady()
  await expect(banner).toHaveCount(0)
  await Promise.all([theirs.context().close(), guest.context().close()])

  await page.goto('/en/admin/announcements')
  await expect(page.getByRole('row').filter({ hasText: `News ${run}` })).toContainText('Showing')
})

test('an end before the start is not saved', async ({ page }) => {
  await startOne(page)
  await panel(page).getByLabel('From').fill('2026-12-10T09:00')
  await panel(page).getByLabel('Until').fill('2026-12-09T09:00')
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(page).getByText('The end has to be after the start.')).toBeVisible()
  await panel(page).getByLabel('Until').fill('')
  await save(page)
  await expect(panel(page).getByText('The end has to be after the start.')).toHaveCount(0)
})

test('a second editor does not overwrite the first', async ({ page, context }) => {
  await startOne(page)
  const other = await context.newPage()
  await other.goto(page.url())
  await panel(page).getByLabel('Who sees it').selectOption('guests')
  await save(page)
  await panel(other).getByLabel('Who sees it').selectOption('members')
  await panel(other).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel(other).getByTestId('save-message')).toContainText('Someone saved this after you opened it.')
  await page.reload()
  await expect(panel(page).getByLabel('Who sees it')).toHaveValue('guests')
})

test('a normal user gets "not found"', async ({ page }) => {
  await signIn(page, member, '/en/admin/announcements')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})
