import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { beforeEach, expect, test } from 'vitest'

// The real public/sw.js, with a stand-in for the browser's caches and for the network.

const site = 'https://treyner.test'
const art = 'https://db.test/storage/v1/object/public/exercise-art'
const code = readFileSync('public/sw.js', 'utf8')

class Cache {
  items = new Map<string, Response>()
  full = false
  private key = (request: string | Request) => new URL(typeof request === 'string' ? request : request.url, site).href
  match = async (request: string | Request) => this.items.get(this.key(request))?.clone()
  put = async (request: string | Request, response: Response) => {
    if (this.full) throw new DOMException('full', 'QuotaExceededError')
    this.items.set(this.key(request), response)
  }
  delete = async (request: string | Request) => this.items.delete(this.key(request))
  keys = async () => [...this.items.keys()].map((url) => new Request(url))
}

type Answer = { status?: number; type?: string; body: string; account?: string; redirected?: boolean; wait?: Promise<unknown> }
type Listener = (event: Record<string, unknown>) => void

let storage: Map<string, Cache>
let network: Map<string, Answer>
let asked: Request[]
let online: boolean
let timers: { run: () => void; ms: number }[]

const html = (title: string, script = 'app.js', more = '') =>
  `<html><head><title>${title}</title><script src="/_next/static/chunks/${script}"></script></head><body>${title}${more}</body></html>`
const page = (path: string, answer: Partial<Answer> = {}) => network.set(site + path, { body: html(path), account: 'guest', ...answer })

function cache(name: string) {
  if (!storage.has(name)) storage.set(name, new Cache())
  return storage.get(name)!
}
const saved = (name = 'treyner-pages') => [...cache(name).items.keys()].map((url) => url.replace(site, '')).sort()

function start(build = 'one') {
  const listeners = new Map<string, Listener>()
  const self = {
    location: new URL(`${site}/sw.js?v=${build}`),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    registration: {},
  }
  const context = createContext({
    self,
    caches: { open: async (name: string) => cache(name), delete: async (name: string) => storage.delete(name) },
    fetch: async (input: string | Request, init?: RequestInit) => {
      const request = typeof input === 'string' ? new Request(new URL(input, site), init) : new Request(input, init)
      asked.push(request)
      if (!online) throw new TypeError('Failed to fetch')
      const answer = network.get(request.url)
      if (!answer) return new Response('missing', { status: 404 })
      await answer.wait
      if (!online) throw new TypeError('Failed to fetch')
      const response = new Response(answer.body, {
        status: answer.status ?? 200,
        headers: { 'content-type': answer.type ?? 'text/html; charset=utf-8', ...(answer.account && { 'x-treyner-account': answer.account }) },
      })
      if (answer.redirected) {
        const copy = response.clone()
        for (const one of [response, copy]) Object.defineProperty(one, 'redirected', { value: true })
        response.clone = () => copy
      }
      return response
    },
    setTimeout: (run: () => void, ms: number) => timers.push({ run, ms }),
    clearTimeout: () => {},
    Response,
    Request,
    URL,
    Promise,
    Date,
    console,
  })
  runInContext(code, context)

  /** Runs one event to its end, with everything it left running. */
  const run = async (type: string, event: Record<string, unknown>) => {
    const work: Promise<unknown>[] = []
    let answer: Promise<Response> | undefined
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (response: Promise<Response>) => (answer = Promise.resolve(response)),
    })
    return { answer, done: () => settle(work) }
  }
  const settle = async (work: Promise<unknown>[]) => {
    for (let index = 0; index < work.length; index += 1) await work[index]
  }
  const get = (path: string, init: { mode?: string; method?: string; headers?: Record<string, string> } = {}) => {
    const url = new URL(path, site).href
    const request = new Request(url, { method: init.method, headers: init.headers })
    Object.defineProperty(request, 'mode', { value: init.mode ?? 'navigate' })
    return run('fetch', { request, preloadResponse: Promise.resolve(undefined) })
  }
  return {
    get,
    /** Opens a page and waits until everything about it is stored. */
    open: async (path: string) => {
      const { answer, done } = await get(path)
      const response = await answer
      await done()
      return response
    },
    tell: async (data: object) => (await run('message', { data })).done(),
    install: async () => (await run('install', {})).done(),
    activate: async () => (await run('activate', {})).done(),
  }
}

beforeEach(() => {
  storage = new Map()
  network = new Map()
  asked = []
  timers = []
  online = true
  for (const file of ['app.js', 'new.js']) network.set(`${site}/_next/static/chunks/${file}`, { body: file, type: 'text/javascript' })
  for (const [path, title] of [['/offline', 'uz off'], ['/ru/offline', 'ru off'], ['/en/offline', 'en off']]) page(path, { body: html(title) })
})

test('a workout is kept with its scripts and its player, and opens without a connection', async () => {
  page('/workouts/a', { body: html('Core &amp; more') })
  page('/workouts/a/play', { body: html('Play', 'app.js', `<link href="${art}/x/start.webp">`) })
  network.set(`${art}/x/start.webp`, { body: 'picture', type: 'image/webp' })
  const worker = start()
  expect(await (await worker.open('/workouts/a'))!.text()).toContain('Core')
  expect(saved()).toEqual(['/workouts/a', '/workouts/a/play'])
  expect(saved('treyner-files')).toEqual([`/_next/static/chunks/app.js`, `${art}/x/start.webp`])
  expect(decodeURIComponent((await cache('treyner-pages').match('/workouts/a'))!.headers.get('x-title')!)).toBe('Core & more')

  online = false
  expect(await (await worker.open('/workouts/a/play'))!.text()).toContain('Play')
  const script = await (await worker.get('/_next/static/chunks/app.js', { mode: 'cors' })).answer
  expect(await script!.text()).toBe('app.js')
  const picture = await (await worker.get(`${art}/x/start.webp`, { mode: 'no-cors' })).answer
  expect(await picture!.text()).toBe('picture')
})

test.each(['/workouts', '/ru/workouts', '/en/exercises/b', '/lessons/c', '/en/plans'])('%s is kept', async (path) => {
  page(path)
  await start().open(path)
  expect(saved()).toEqual([path])
})

test.each(['/', '/en', '/progress', '/en/history', '/my-plan', '/profile', '/admin', '/en/admin/users', '/admin/workouts', '/sign-in', '/security', '/workouts/a/b/c'])(
  '%s is never kept, and offline shows the offline page',
  async (path) => {
    page(path, { account: 'anna' })
    const worker = start()
    await worker.install()
    await worker.open(path)
    await worker.tell({ type: 'visited', path })
    expect(saved()).toEqual([])
    online = false
    expect(await (await worker.open(path))!.text()).toContain(path.startsWith('/en') ? 'en off' : 'uz off')
  },
)

test('a page opened inside the app is kept when the app says so, once', async () => {
  page('/en/exercises/b')
  const worker = start()
  await worker.tell({ type: 'visited', path: '/en/exercises/b' })
  expect(saved()).toEqual(['/en/exercises/b'])
  // Asked for quietly: the proxy leaves the language cookie alone.
  expect(asked[0].headers.get('x-treyner-save')).toBe('1')
  const before = asked.length
  await worker.tell({ type: 'visited', path: '/en/exercises/b' })
  expect(asked.length).toBe(before)
})

test('a search is not kept; without a connection it leads to the whole list', async () => {
  page('/workouts')
  page('/workouts?q=x', { body: html('found') })
  const worker = start()
  await worker.open('/workouts')
  await worker.open('/workouts?q=x')
  expect(saved()).toEqual(['/workouts'])
  online = false
  const answer = await worker.open('/workouts?q=x')
  expect([answer!.status, answer!.headers.get('location')]).toEqual([302, `${site}/workouts`])
})

test.each<[string, Partial<Answer>]>([
  ['a server error', { status: 500 }],
  ['a redirect', { redirected: true }],
  ['a page whose data failed', { body: html('x', 'app.js', '<template data-dgst="1"></template>') }],
  ['something that is no page', { type: 'application/json' }],
])('%s does not replace a kept page', async (_, bad) => {
  page('/workouts', { body: html('good') })
  const worker = start()
  await worker.open('/workouts')
  page('/workouts', bad)
  await worker.open('/workouts')
  online = false
  expect(await (await worker.open('/workouts'))!.text()).toContain('good')
})

test('a server error shows the kept page', async () => {
  page('/workouts', { body: html('good') })
  const worker = start()
  await worker.open('/workouts')
  page('/workouts', { status: 503, body: 'down' })
  expect(await (await worker.open('/workouts'))!.text()).toContain('good')
})

test.each<[string, Partial<Answer>]>([
  ['404', { status: 404 }],
  ['noindex', { body: html('gone', 'app.js', '<meta name="robots" content="noindex"/>') }],
])('a page that no longer exists (%s) is let go', async (_, gone) => {
  page('/lessons/c')
  const worker = start()
  await worker.open('/lessons/c')
  page('/lessons/c', gone)
  await worker.open('/lessons/c')
  expect(saved()).toEqual([])
})

test('a page is kept only with all its scripts', async () => {
  page('/workouts', { body: html('x', 'lost.js') })
  await start().open('/workouts')
  expect(saved()).toEqual([])
})

test('pages of one account are gone when another account, or nobody, opens the app', async () => {
  page('/workouts/a', { account: 'anna' })
  page('/workouts/a/play', { account: 'anna' })
  page('/progress', { account: 'guest' })
  const worker = start()
  await worker.open('/workouts/a')
  expect(saved()).toHaveLength(2)
  await worker.open('/progress')
  expect(saved()).toEqual([])
  // Also after the browser has stopped the worker and started it again.
  await worker.open('/workouts/a')
  page('/progress', { account: 'boris' })
  await start().open('/progress')
  expect(saved()).toEqual([])
})

test('an answer asked for before signing out is not kept', async () => {
  let arrive = () => {}
  page('/workouts', { account: 'anna', wait: new Promise<void>((resolve) => (arrive = resolve)) })
  const worker = start()
  const { answer, done } = await worker.get('/workouts')
  await worker.tell({ type: 'forget' })
  arrive()
  await answer
  await done()
  expect(saved()).toEqual([])
})

test('a late answer for the old account does not bring it back', async () => {
  let arrive = () => {}
  page('/en/workouts', { account: 'anna', wait: new Promise<void>((resolve) => (arrive = resolve)) })
  page('/en', { account: 'boris' })
  page('/en/plans', { account: 'boris' })
  const worker = start()
  const late = await worker.get('/en/workouts')
  await worker.open('/en')
  await worker.open('/en/plans')
  arrive()
  await late.answer
  await late.done()
  expect(saved()).toEqual(['/en/plans'])
})

test('a new version takes the kept pages again and throws away files nobody needs', async () => {
  page('/workouts', { body: html('old') })
  const old = start('one')
  await old.install()
  await old.open('/workouts')
  await old.tell({ type: 'visited', path: '/' })

  for (const path of ['/workouts', '/offline', '/ru/offline', '/en/offline']) page(path, { body: html('new', 'new.js') })
  const next = start('two')
  await next.install()
  await next.activate()
  await next.tell({ type: 'visited', path: '/' })
  expect(saved('treyner-files')).toEqual(['/_next/static/chunks/new.js'])
  online = false
  expect(await (await next.open('/workouts'))!.text()).toContain('new')
})

test('while a new version cannot reach the network, the old pages keep working', async () => {
  page('/workouts', { body: html('old') })
  const old = start('one')
  await old.install()
  await old.open('/workouts')

  for (const path of ['/offline', '/ru/offline', '/en/offline']) page(path, { body: html('off', 'new.js') })
  const next = start('two')
  await next.install()
  online = false
  await next.tell({ type: 'visited', path: '/' })
  expect(await (await next.open('/workouts'))!.text()).toContain('old')
  expect(saved('treyner-files')).toContain('/_next/static/chunks/app.js')
  // Back online, it catches up by itself.
  online = true
  page('/workouts', { body: html('new', 'new.js') })
  await next.tell({ type: 'visited', path: '/' })
  expect(saved('treyner-files')).toEqual(['/_next/static/chunks/new.js'])
})

test('cleaning up after a release leaves the files of a page that is just being kept', async () => {
  let arrive = () => {}
  page('/plans', { body: html('x', 'new.js', '<script src="/_next/static/chunks/slow.js"></script>') })
  network.set(`${site}/_next/static/chunks/slow.js`, { body: 'slow', type: 'text/javascript', wait: new Promise<void>((resolve) => (arrive = resolve)) })
  const worker = start('two')
  const { answer, done } = await worker.get('/plans')
  await answer
  // new.js is stored by now, slow.js is still on its way.
  await new Promise((resolve) => setTimeout(resolve, 5))
  expect(saved('treyner-files')).toEqual(['/_next/static/chunks/new.js'])
  await worker.tell({ type: 'visited', path: '/' })
  arrive()
  await done()
  expect(saved()).toEqual(['/plans'])
  expect(saved('treyner-files')).toEqual(['/_next/static/chunks/new.js', '/_next/static/chunks/slow.js'])
})

test('installing fails without an offline page, so the browser tries again', async () => {
  online = false
  await expect(start().install()).rejects.toThrow()
})

test('with no answer in five seconds the kept page shows', async () => {
  page('/workouts', { body: html('kept') })
  const worker = start()
  await worker.open('/workouts')
  page('/workouts', { body: html('late'), wait: new Promise(() => {}) })
  const { answer } = await worker.get('/workouts')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(timers.at(-1)!.ms).toBe(5000)
  timers.at(-1)!.run()
  expect(await (await answer)!.text()).toContain('kept')
})

test('a full phone still shows the page', async () => {
  page('/workouts')
  for (const name of ['treyner-pages', 'treyner-files', 'treyner-meta']) cache(name).full = true
  expect((await start().open('/workouts'))!.status).toBe(200)
})

test('forms, answers for the app itself, sign-in callbacks and other sites are left alone', async () => {
  const worker = start()
  for (const request of [
    worker.get('/workouts', { method: 'POST' }),
    worker.get('/workouts?_rsc=1', { mode: 'cors', headers: { rsc: '1' } }),
    worker.get('/auth/callback?code=1'),
    worker.get('https://elsewhere.test/a.png', { mode: 'no-cors' }),
  ])
    expect((await request).answer).toBeUndefined()
})

test('only the sixty newest pages are kept', async () => {
  const worker = start()
  for (let index = 0; index < 62; index += 1) {
    page(`/exercises/${index}`)
    await worker.open(`/exercises/${index}`)
  }
  expect(saved()).toHaveLength(60)
  expect(saved()).toContain('/exercises/61')
  expect(saved()).not.toContain('/exercises/0')
})

test('without a connection the app starts in the language used last, or the one it was installed in', async () => {
  const worker = start()
  await worker.install()
  online = false
  expect(await (await worker.open('/?app=en'))?.text()).toContain('en off')
  await worker.tell({ type: 'visited', path: '/profile', language: 'uz' })
  expect(await (await worker.open('/?app=en'))?.text()).toContain('uz off')
  await worker.tell({ type: 'visited', path: '/ru/profile', language: 'ru' })
  expect(await (await worker.open('/?app=en'))?.text()).toContain('ru off')
  // Any other address says its own language.
  expect(await (await worker.open('/en/progress'))?.text()).toContain('en off')
})
