import { expect, test, type Browser, type Page } from '@playwright/test'
import { addLogs, apiAs, hasSupabase, makeUser, service, signIn, type TestUser } from './supabase'
import { buttonsOf, codeIn, follow, giveCode, inbox, startFrom, tap, useBot, write } from './telegram'
import { totp } from './totp'

// Telegram and Google are played by tests/e2e/stand-in.ts; everything after them is the real thing.
test.skip(!hasSupabase, 'needs the local copy of Supabase')

test.describe.configure({ mode: 'parallel' })

type Person = { number: string; name: string; email?: string }
const person = (over: Partial<Person> = {}): Person => {
  const number = String(Math.floor(1e9 + Math.random() * 1e9))
  return { number, name: `Person ${number}`, ...over }
}
const made: string[] = []
test.afterAll(async () => {
  const db = service()
  for (const id of made) await db.auth.admin.deleteUser(id)
})

const allow = async (page: Page, who: Person) => {
  await page.getByLabel('number').fill(who.number)
  await page.getByLabel('name').fill(who.name)
  if (who.email) await page.getByLabel('email').fill(who.email)
  await page.getByRole('button', { name: 'Allow' }).click()
}
const enter = async (page: Page, service: 'Telegram' | 'Google', who: Person, next = '/en/profile') => {
  await page.goto(`/en/sign-in?next=${encodeURIComponent(next)}`)
  await page.getByRole('button', { name: `Continue with ${service}` }).click()
  await (service === 'Telegram' ? useBot : allow)(page, who)
}
const agree = async (page: Page) => {
  await expect(page).toHaveURL(/\/en\/welcome/)
  await page.getByRole('button', { name: 'I agree, I am 18 or older' }).click()
}
/** The account somebody's own number at Telegram or Google opens, straight from the database. */
const accountOf = async (who: Person) => {
  const { data } = await service().auth.admin.listUsers({ perPage: 1000 })
  const found = data.users.filter((user) => (user.user_metadata.full_name ?? user.user_metadata.name) === who.name || user.email === who.email)
  for (const { id } of found) if (!made.includes(id)) made.push(id)
  return found
}
const consents = async (id: string) => (await service().from('consents').select('version').eq('user_id', id)).data ?? []

for (const method of ['Telegram', 'Google'] as const) {
  test(`a stranger gets in with ${method}, agrees once, and comes back without being asked`, async ({ page }) => {
    const who = person(method === 'Google' ? { email: `${crypto.randomUUID()}@example.com` } : {})
    await enter(page, method, who)
    await expect(page).toHaveURL(/\/en\/welcome\?next=%2Fen%2Fprofile$/)
    const [account] = await accountOf(who)
    expect(await consents(account.id)).toEqual([])

    // Nothing else opens before the answer, and the text itself does.
    for (const path of ['/en', '/en/history', '/en/profile', '/en/workouts', '/en/connect']) {
      await page.goto(path)
      await expect(page, path).toHaveURL(/\/en\/welcome/)
    }
    await page.goto('/en/privacy')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
    await expect(page).toHaveURL(/\/en\/privacy$/)

    await page.goto('/en/profile')
    await agree(page)
    await expect(page).toHaveURL(/\/en\/profile$/)
    await expect(page.getByTestId(`way-${method.toLowerCase()}`)).toBeVisible()
    await expect(page.getByText(who.email ?? who.name).first()).toBeVisible()
    expect(await consents(account.id)).toHaveLength(1)

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await enter(page, method, who)
    await expect(page).toHaveURL(/\/en\/profile$/)
    expect(await accountOf(who)).toHaveLength(1)
  })
}

test('somebody who does not agree leaves nothing behind', async ({ page }) => {
  const who = person()
  await enter(page, 'Telegram', who)
  await expect(page.getByText('the account you just opened is deleted')).toBeVisible()
  await page.getByRole('button', { name: 'I do not agree' }).click()
  await expect(page).toHaveURL(/\/en$/)
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  expect(await accountOf(who)).toEqual([])
})

test('somebody who cancels halfway is told, and can go on', async ({ page }) => {
  await page.goto('/en/sign-in?next=/en/history')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fhistory&link=cancelled/)
  await expect(page.getByTestId('form-message')).toHaveText('You did not finish signing in. Nothing was saved. Try again or choose another way.')
})

test('a disabled account stays shut, whichever way it is opened', async ({ page }) => {
  const who = person()
  await enter(page, 'Telegram', who)
  await agree(page)
  await expect(page).toHaveURL(/\/en\/profile$/)
  const [{ id }] = await accountOf(who)
  await service().from('account_flags').update({ disabled: true }).eq('user_id', id)
  await page.goto('/en/profile')
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await enter(page, 'Telegram', who)
  await expect(page.getByTestId('form-message')).toHaveText('This account has been switched off.')
  await page.goto('/en/profile')
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
})

test('people from before the policy changed agree again and keep everything', async ({ page }) => {
  const old = await makeUser('user', '2026-12-27')
  made.push(old.id)
  await addLogs(old, [{ id: crypto.randomUUID(), localDate: '2026-12-20', durationSeconds: 60, kcal: 5 }])
  await signIn(page, old, '/en/history')
  await expect(page).toHaveURL(/\/en\/welcome/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We changed the privacy policy')
  await page.getByRole('button', { name: 'Not now, sign out' }).click()
  await expect(page).toHaveURL(/\/en$/)
  expect((await service().from('workout_logs').select('id').eq('user_id', old.id)).data).toHaveLength(1)
  await signIn(page, old, '/en/history')
  await agree(page)
  await expect(page).toHaveURL(/\/en\/history$/)
  await expect(page.getByText('Dataset')).toBeVisible()
})

test.describe('adding and removing ways to sign in', () => {
  let user: TestUser
  test.beforeEach(async () => {
    user = await makeUser('user')
    made.push(user.id)
    await addLogs(user, [{ id: crypto.randomUUID(), localDate: '2026-12-20', durationSeconds: 60, kcal: 5 }])
  })

  const add = async (page: Page, method: 'Telegram' | 'Google', who: Person) => {
    await page.getByRole('button', { name: `Add ${method}` }).click()
    await (method === 'Telegram' ? useBot : allow)(page, who)
  }

  test('Telegram added to an email account opens the same account, and can go again', async ({ page, browser }) => {
    const who = person()
    await signIn(page, user, '/en/profile')
    await expect(page.getByTestId('way-email').getByRole('button')).toHaveCount(0)
    await add(page, 'Telegram', who)
    await expect(page.getByTestId('ways-message')).toHaveText('Added. From now on you can sign in with it too.')
    await expect(page.getByTestId('way-telegram')).toBeVisible()

    const other = await (browser as Browser).newPage()
    await enter(other, 'Telegram', who, '/en/history')
    await expect(other.getByText('Dataset')).toBeVisible()
    await other.close()

    await page.getByTestId('way-telegram').getByRole('button', { name: 'Remove' }).click()
    await page.getByTestId('way-telegram').getByRole('button', { name: 'Yes, remove' }).click()
    await expect(page.getByTestId('ways-message')).toHaveText('Removed. You can no longer sign in with it.')
    await expect(page.getByTestId('way-telegram')).toHaveCount(0)
  })

  test('one that opens another account is refused, and neither account changes', async ({ page, browser }) => {
    const who = person()
    const other = await (browser as Browser).newPage()
    await enter(other, 'Telegram', who)
    await agree(other)
    await expect(other).toHaveURL(/\/en\/profile$/)
    await other.close()
    const [theirs] = await accountOf(who)

    await signIn(page, user, '/en/profile')
    await add(page, 'Telegram', who)
    await expect(page.getByTestId('ways-message')).toContainText('It already opens another TREYNER account, so nothing was changed.')
    await expect(page.getByTestId('way-telegram')).toHaveCount(0)
    const [mine, second] = await Promise.all([user.id, theirs.id].map((id) => service().auth.admin.getUserById(id)))
    expect(mine.data.user?.identities?.map(({ provider }) => provider)).toEqual(['email'])
    expect(second.data.user?.identities?.map(({ provider }) => provider)).toEqual(['keycloak'])
  })

  test('changing one’s mind adds nothing', async ({ page }) => {
    await signIn(page, user, '/en/profile')
    await page.getByRole('button', { name: 'Add Google' }).click()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByTestId('ways-message')).toHaveText('You did not finish, so nothing was added.')
  })

  test('the last way in cannot be removed', async ({ page }) => {
    await enter(page, 'Telegram', person())
    await agree(page)
    await expect(page.getByTestId('way-telegram')).toBeVisible()
    await expect(page.getByTestId('way-telegram').getByRole('button')).toHaveCount(0)
  })

  test('Google with the email of an account opens that account, not a second one', async ({ page }) => {
    const who = person({ email: user.email })
    await enter(page, 'Google', who, '/en/history')
    await expect(page.getByText('Dataset')).toBeVisible()
    expect((await service().auth.admin.getUserById(user.id)).data.user?.identities?.map(({ provider }) => provider).sort()).toEqual(['email', 'gitlab'])
  })
})

test.describe('a new password by code', () => {
  /** What the email would say. Templates cannot be chosen in the local copy, so the code comes from Supabase itself. */
  const codeFor = async (email: string) => (await service().auth.admin.generateLink({ type: 'recovery', email })).data.properties!.email_otp

  test('works in any browser, and the old password stops', async ({ page }) => {
    const user = await makeUser('user')
    made.push(user.id)
    await page.goto('/en/sign-in')
    await page.getByRole('link', { name: 'Forgot your password?' }).click()
    await expect(page).toHaveURL(/\/en\/forgot-password$/)
    // The page before stays in the document for a while, hidden.
    await page.getByLabel('Email').filter({ visible: true }).fill(user.email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('status')).toContainText('a code of six digits')
    const code = await codeFor(user.email)
    await page.getByLabel('Code from the email').fill(code === '000000' ? '111111' : '000000')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByTestId('form-message')).toHaveText('That code is not right. Enter the newest one.')
    await page.getByLabel('Code from the email').fill(`${code.slice(0, 3)} ${code.slice(3)}`)
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/en\/new-password$/)
    const password = crypto.randomUUID()
    await page.getByLabel('New password').fill(password)
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page).toHaveURL(/\/en$/)
    await apiAs({ ...user, password })
    await expect(apiAs(user)).rejects.toThrow(/Invalid login credentials/)
  })

  test('an address without an account gets the same answer', async ({ page }) => {
    await page.goto('/en/forgot-password')
    await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.com`)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('status')).toContainText('a code of six digits')
  })
})

test.describe('the bot', () => {
  const ask = async (page: Page, next = '/en/profile') => {
    await page.goto(`/en/sign-in?next=${encodeURIComponent(next)}`)
    await page.getByRole('button', { name: 'Continue with Telegram' }).click()
    return startFrom(page)
  }
  const message = (page: Page) => page.getByTestId('form-message')

  test('asks a stranger to follow the channel first, and sends the code after', async ({ page }) => {
    const who = person()
    const start = await ask(page)
    await write(page, who, start)
    const [first] = await inbox(page, who.number)
    expect(codeIn(first)).toBeUndefined()
    expect(first.text).toContain('follow our channel first')
    const [channel, joined] = buttonsOf(first)
    expect(channel.url).toBe('https://t.me/Salohiddinsvlog')

    const early = crypto.randomUUID()
    await tap(page, who, joined.callback_data!, early)
    expect((await inbox(page, early))[0].text).toContain('You do not follow the channel yet')
    expect(await inbox(page, who.number)).toHaveLength(1)

    await follow(page, who)
    await tap(page, who, joined.callback_data!)
    const code = codeIn((await inbox(page, who.number))[1])!
    await giveCode(page, `${code.slice(0, 3)} ${code.slice(3)}`)
    await agree(page)
    await expect(page).toHaveURL(/\/en\/profile$/)
    await accountOf(who)
  })

  test('a wrong code, a used one and one from another browser open nothing', async ({ page, browser }) => {
    const who = person()
    await follow(page, who)
    const start = await ask(page)
    await write(page, who, start)
    const code = codeIn((await inbox(page, who.number))[0])!
    await giveCode(page, code === '000000' ? '111111' : '000000')
    await expect(message(page)).toHaveText('That code is not right. Enter the newest one.')

    const other = await (browser as Browser).newPage()
    await ask(other)
    await giveCode(other, code)
    await expect(message(other)).toHaveText('That code no longer works. Get a new one from the bot and type it here.')
    await other.close()
    expect(await accountOf(who)).toEqual([])

    // The newest code is the one that counts.
    await write(page, who, start)
    const newest = codeIn((await inbox(page, who.number))[1])!
    await giveCode(page, newest)
    await agree(page)
    await expect(page).toHaveURL(/\/en\/profile$/)
    expect(await accountOf(who)).toHaveLength(1)
  })

  test('listens only to Telegram', async ({ page }) => {
    const who = person()
    for (const secret of ['', 'guess', '0'.repeat(64)]) expect((await write(page, who, '/start', secret)).status()).toBe(401)
    expect(await inbox(page, who.number)).toEqual([])
  })

  test('the page does not open without having been asked for', async ({ page }) => {
    await page.goto('/en/sign-in/telegram?next=/en/history')
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fhistory$/)
  })
})

test.describe('inside other apps', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22G86 Instagram 400.0.0 (iPhone15,2)' })
  test('Google gives way to the phone’s browser, and Telegram works', async ({ page }) => {
    await page.goto('/en/sign-in?next=/en/history')
    await expect(page.getByTestId('open-outside')).toContainText('Google does not work inside this app.')
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Continue with Telegram' }).click()
    await expect(page.getByRole('link', { name: 'Open the bot' })).toBeVisible()
  })
})

test('an admin finds somebody without an email, and staff codes count for Telegram too', async ({ page, browser }) => {
  const [admin, who] = [await makeUser('admin'), person()]
  made.push(admin.id)
  const phone = await (browser as Browser).newPage()
  await enter(phone, 'Telegram', who)
  await agree(phone)
  await expect(phone).toHaveURL(/\/en\/profile$/)
  const [{ id }] = await accountOf(who)

  await signIn(page, admin, `/en/admin/users?q=${encodeURIComponent(who.name)}`)
  await page.getByRole('link', { name: who.name }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(who.name)
  await expect(page.getByText('Telegram', { exact: true })).toBeVisible()
  const file = await page.request.get('/en/admin/users/export')
  expect(await file.text()).toContain(who.name)

  // Staff without an email: in, with their name in the menu, and out again once a code is owed.
  await service().from('user_roles').update({ role: 'editor' }).eq('user_id', id)
  await phone.goto('/en/admin')
  await expect(phone.getByTestId('admin-menu')).toBeVisible()
  await expect(phone.getByText(who.name)).toBeVisible()
  // Supabase makes no authenticator without an email, so Google comes first.
  await phone.goto('/en/security')
  await phone.getByRole('link', { name: 'Go to Profile' }).click()
  await phone.getByRole('button', { name: 'Add Google' }).click()
  await allow(phone, person({ name: who.name, email: `${crypto.randomUUID()}@example.com` }))
  await expect(phone.getByTestId('way-google')).toBeVisible()
  await phone.goto('/en/security')
  await phone.getByRole('button', { name: 'Add an authenticator' }).click()
  await phone.getByLabel('Code', { exact: true }).fill(totp(await phone.getByTestId('authenticator-key').innerText()))
  await phone.getByRole('button', { name: 'Confirm' }).click()
  await expect(phone.getByRole('link', { name: 'Back to admin' })).toBeVisible()
  await phone.context().clearCookies()
  await enter(phone, 'Telegram', who, '/en/admin')
  await expect(phone).toHaveURL(/\/en\/sign-in\/code/)
  await phone.goto('/en/admin/exercises')
  await expect(phone).toHaveURL(/\/en\/sign-in\/code/)
  await phone.close()
})
