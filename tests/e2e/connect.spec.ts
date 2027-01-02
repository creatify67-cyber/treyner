import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { addLogs, hasSupabase, makePublishedExercise, makeUser, removeExercise, removeUser, service, signIn, type TestExercise, type TestUser } from './supabase'

// "Sign in with Treyner" as another app uses it: a real registered app, real tokens, and the real database rules.
test.skip(!hasSupabase, 'needs the local copy of Supabase')
test.describe.configure({ mode: 'parallel' })

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const BACK = 'http://localhost:8799/api/treyner/callback'
// Not today or yesterday: the test of the dashboard counts those while this one runs.
const trained = new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10)

type App = { id: string; secret: string; name: string }
let app: App, user: TestUser, admin: TestUser, exercise: TestExercise

test.beforeAll(async () => {
  const name = `Test app ${crypto.randomUUID().slice(0, 8)}`
  const { data, error } = await service().auth.admin.oauth.createClient({ client_name: name, redirect_uris: [BACK] })
  if (error) throw error
  app = { id: data.client_id, secret: data.client_secret!, name }
  ;[user, admin, exercise] = await Promise.all([makeUser('user'), makeUser('admin'), makePublishedExercise({ primary_muscles: ['chest'] })])
  for (const who of [user, admin]) {
    const id = crypto.randomUUID()
    await addLogs(who, [{ id, localDate: trained, durationSeconds: 1230, kcal: 99 }], [{ logId: id, exercise }])
  }
})
test.afterAll(async () => {
  await Promise.all([removeUser(user), removeUser(admin)])
  await removeExercise(exercise)
  if (app) await service().auth.admin.oauth.deleteClient(app.id)
})

const basic = () => `Basic ${Buffer.from(`${app.id}:${app.secret}`).toString('base64')}`

/** Opens the app's "Sign in with Treyner" address. */
async function ask(page: Page) {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  await page.route(`${BACK}**`, (route) => route.fulfill({ body: 'Back in the app' }))
  const query = new URLSearchParams({ response_type: 'code', client_id: app.id, redirect_uri: BACK, scope: 'openid profile', state: 'abc', code_challenge: challenge, code_challenge_method: 'S256' })
  await page.goto(`${url}/auth/v1/oauth/authorize?${query}`)
  return verifier
}
async function tokens(page: Page, verifier: string) {
  await page.waitForURL(`${BACK}**`)
  const back = new URL(page.url())
  expect(back.searchParams.get('state')).toBe('abc')
  const response = await fetch(`${url}/auth/v1/oauth/token`, {
    method: 'POST',
    headers: { authorization: basic(), 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: BACK, code_verifier: verifier }),
  })
  expect(response.status).toBe(200)
  return (await response.json()) as { access_token: string; refresh_token: string }
}
const call = (token: string, path: string, init: RequestInit = {}) =>
  fetch(`${url}${path}`, { ...init, headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } })
const training = async (token: string) => (await call(token, '/rest/v1/rpc/my_training', { method: 'POST', body: JSON.stringify({ since: '2020-01-01' }) })).json()

/** Signed in, in English, before the app asks. */
const start = async (page: Page, who: TestUser) => {
  await signIn(page, who, '/en/profile')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  return ask(page)
}

test('sharing: the person sees what is shared, the app gets exactly that, and Profile ends it at once', async ({ page }) => {
  const verifier = await start(page, user)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Sign in to ${app.name} with TREYNER`)
  await expect(page.getByText(`Your TREYNER account: ${user.email}`)).toBeVisible()
  await expect(page.getByText('can see the name, username, picture and email of your account')).toBeVisible()
  await expect(page.getByText('You go back to localhost:8799.')).toBeVisible()
  await page.getByRole('button', { name: 'Sign in and share my workouts' }).click()
  const { access_token: token, refresh_token: refresh } = await tokens(page, verifier)
  expect(await training(token)).toEqual({
    sharing: true,
    daysPerWeek: null,
    workouts: [{ day: trained, minutes: 21 }],
    exercises: [{ day: trained, main: ['chest'], helpers: [] }],
  })

  // Asked again, the person is not bothered a second time.
  const again = await ask(page)
  await tokens(page, again)

  await page.goto('/en/profile')
  const card = page.getByTestId('connected-app')
  await expect(card).toContainText(app.name)
  await card.getByRole('checkbox', { name: 'Share my workouts' }).uncheck()
  await expect(card.getByRole('checkbox')).toBeEnabled()
  expect(await training(token)).toEqual({ sharing: false })
  await card.getByRole('checkbox').check()
  await expect(card.getByRole('checkbox')).toBeEnabled()
  expect(await training(token)).toMatchObject({ sharing: true })

  await card.getByRole('button', { name: 'Disconnect' }).click()
  await card.getByRole('button', { name: 'Yes, disconnect' }).click()
  await expect(page.getByText('Nothing is connected now.')).toBeVisible()
  expect(await training(token)).toBeNull()
  const renewed = await fetch(`${url}/auth/v1/oauth/token`, {
    method: 'POST',
    headers: { authorization: basic(), 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
  })
  expect(renewed.status).toBeGreaterThanOrEqual(400)
})

test('an admin who shares nothing: the token opens no data and cannot touch the account', async ({ page }) => {
  const verifier = await start(page, admin)
  await page.getByRole('button', { name: 'Sign in without sharing' }).click()
  const { access_token: token } = await tokens(page, verifier)
  expect(await training(token)).toEqual({ sharing: false })

  // Every table and view the API knows, asked with the app's token. Counting would be enough to leak.
  const shape = (await (await fetch(`${url}/rest/v1/`, { headers: { apikey: process.env.SUPABASE_SECRET_KEY! } })).json()) as { definitions: object }
  const tables = Object.keys(shape.definitions)
  expect(tables).toContain('profiles')
  for (const table of tables) {
    const response = await call(token, `/rest/v1/${table}?select=*&limit=1`)
    const body = await response.json()
    expect(response.status === 200 ? body : [], `${table}: ${JSON.stringify(body)}`).toEqual([])
  }
  expect((await call(token, '/rest/v1/rpc/admin_users', { method: 'POST', body: '{"search":null,"only_role":null,"only_disabled":null,"page":1}' })).status).toBe(403)
  expect((await call(token, '/rest/v1/rpc/delete_my_account', { method: 'POST', body: '{}' })).status).toBe(403)
  const files = await call(token, '/storage/v1/object/list/exercise-art', { method: 'POST', body: '{"prefix":"","limit":1}' })
  expect(files.status === 200 ? await files.json() : []).toEqual([])
  const upload = await call(token, `/storage/v1/object/exercise-art/${crypto.randomUUID()}.webp`, { method: 'POST', body: 'x', headers: { 'content-type': 'image/webp' } })
  expect(upload.ok).toBe(false)

  // The account itself: nothing can be changed, added or ended with it.
  for (const [method, path, body] of [
    ['PUT', '/auth/v1/user', '{"password":"something-else-123"}'],
    ['GET', '/auth/v1/user/identities/authorize?provider=keycloak', undefined],
    ['POST', '/auth/v1/factors', '{"factor_type":"totp"}'],
    ['GET', '/auth/v1/user/oauth/grants', undefined],
  ] as const)
    expect((await call(token, path, { method, body })).status, path).toBe(403)
})

test('saying no goes back to the app without a way in', async ({ page }) => {
  const other = await makeUser('user')
  try {
    await start(page, other)
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.waitForURL(`${BACK}**`)
    expect(new URL(page.url()).searchParams.get('error')).toBe('access_denied')
    await page.goto('/en/profile')
    await expect(page.getByRole('heading', { name: 'Ways to sign in' })).toBeVisible()
    await expect(page.getByTestId('connected-app')).toHaveCount(0)
  } finally {
    await removeUser(other)
  }
})

test('somebody signed out signs in first and then sees the question; an old request says so', async ({ page }) => {
  const other = await makeUser('user')
  try {
    await page.goto('/en')
    await ask(page)
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fconnect%3Fauthorization_id/)
    await page.getByLabel('Email').fill(other.email)
    await page.getByLabel('Password').fill(other.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Sign in to ${app.name} with TREYNER`)
    await page.goto('/en/connect?authorization_id=long-gone')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This request has run out')
  } finally {
    await removeUser(other)
  }
})

test('the older connection by a code still works, and can be ended in Profile', async ({ page }) => {
  const other = await makeUser('user')
  try {
    await signIn(page, other, '/en/connect')
    await page.getByRole('button', { name: 'Allow' }).click()
    const code = await page.locator('code').innerText()
    const shared = () => fetch(`${url}/rest/v1/rpc/shared_training`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ code, since: '2020-01-01' }) }).then((answer) => answer.json())
    expect(await shared()).toEqual({ daysPerWeek: null, workouts: [], exercises: [] })
    await page.goto('/en/profile')
    await page.getByTestId('connected-by-code').getByRole('button', { name: 'Disconnect' }).click()
    await page.getByTestId('connected-by-code').getByRole('button', { name: 'Yes, disconnect' }).click()
    await expect(page.getByText('Nothing is connected now.')).toBeVisible()
    expect(await shared()).toBeNull()
  } finally {
    await removeUser(other)
  }
})
