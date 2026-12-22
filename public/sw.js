// The service worker: pages of the library, workouts and the player open again without a connection.
//
// - The network always comes first. A kept page shows only when the network fails, or is silent for 5 seconds.
// - A page is kept as a whole HTML document, together with every script and font it names, so it always
//   matches its own files, whatever is released later.
// - Kept pages belong to one account. The server names the account of each page in a header; a page for
//   somebody else empties the list first, and so does signing in or out.
// - The app registers this file as /sw.js?v=<build>, so every release installs it anew.
//
// To switch it off: publish a file here that calls `self.registration.unregister()` and deletes the caches.

const PAGES = 'treyner-pages'
const FILES = 'treyner-files'
const SHELL = 'treyner-shell'
const META = 'treyner-meta'

const BUILD = new URL(self.location.href).searchParams.get('v') ?? ''
const ORIGIN = self.location.origin
const OFFLINE = { uz: '/offline', ru: '/ru/offline', en: '/en/offline' }

/** Only these are kept. Everything else shows the offline page. */
const KEPT = /^(\/(ru|en))?\/(workouts|plans|exercises|lessons)(\/[^/]+)?$/
const PLAYER = /^(\/(ru|en))?\/workouts\/[^/]+\/play$/
const WORKOUT = /^(\/(ru|en))?\/workouts\/[^/]+$/
const isKept = (path) => KEPT.test(path) || PLAYER.test(path)

const SILENCE_MS = 5_000
const FRESH_MS = 10 * 60_000
const MOST_PAGES = 60

const languageOf = (path) => /^\/(ru|en)(\/|$)/.exec(path)?.[1] ?? 'uz'

// ---- Whose pages these are ----

/** Counts requests and changes of account, to know which came first. */
let clock = 0
/** Answers asked for before this belong to somebody who is gone. */
let accountSince = 0
/** The newest request known to be from the present account. */
let confirmed = 0
let queue = Promise.resolve()
/** One change to the kept pages at a time. */
const inTurn = (work) => (queue = queue.then(work, work))

async function empty() {
  const pages = await caches.open(PAGES)
  await Promise.all((await pages.keys()).map((key) => pages.delete(key)))
}

/** Empties the list when `account` is a new one. False when the answer is from somebody who is gone, or nobody knows whose it is. */
async function belongs(account, asked) {
  if (!account || asked < accountSince) return false
  const meta = await caches.open(META)
  if ((await (await meta.match('/account'))?.text()) !== account) {
    if (asked < confirmed) return false
    // Emptied first: if anything fails after this, nothing of the other account is left.
    await empty()
    accountSince = asked
    await meta.put('/account', new Response(account))
  }
  confirmed = Math.max(confirmed, asked)
  return true
}

// ---- Keeping ----

const staticFiles = (html) => [...new Set(html.match(/\/_next\/static\/[\w./~%-]+\.(?:js|css|woff2)/g))]
const pictures = (html) => [...new Set(html.match(/https:\/\/[^"'\\\s<>]+\/exercise-art\/[^"'\\\s<>?]+/g))]
const isPicture = (url) => url.pathname.startsWith('/storage/v1/object/public/exercise-art/')

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" }
const titleOf = (html) => (/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '').replace(/&(amp|lt|gt|quot|#x27);/g, (found) => ENTITIES[found])

async function keepFile(files, address) {
  if (await files.match(address)) return
  const picture = !address.startsWith('/')
  // A plain answer from another site counts as many megabytes of the phone's storage; one with CORS does not.
  const response = await fetch(address, picture ? { mode: 'cors', credentials: 'omit' } : {})
  if (!response.ok) throw new Error(`Could not keep ${address}`)
  await files.put(address, response)
}

async function read(response) {
  const html = await response.text()
  const isPage = (response.headers.get('content-type') ?? '').startsWith('text/html')
  if (response.status === 404 || (response.ok && html.includes('<meta name="robots" content="noindex"'))) return { state: 'gone' }
  // `data-dgst` and `$RX(` mark a part of the page whose data did not load.
  if (!response.ok || response.redirected || !isPage || /data-dgst=|\$RX\("/.test(html)) return { state: 'bad' }
  return { state: 'good', html }
}

const toKept = (html) =>
  new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-title': encodeURIComponent(titleOf(html)),
      'x-saved': String(Date.now()),
      'x-build': BUILD,
    },
  })

/** Keeps one answer, or lets the page go when it no longer exists. */
async function keep(path, response, asked) {
  const account = response.headers.get('x-treyner-account')
  const { state, html } = isKept(path) ? await read(response) : { state: 'bad' }
  const keepScripts = async () => {
    const files = await caches.open(FILES)
    await Promise.all(staticFiles(html).map((address) => keepFile(files, address)))
  }
  if (state === 'good') await keepScripts()
  await inTurn(async () => {
    if (!(await belongs(account, asked)) || state === 'bad') return
    const pages = await caches.open(PAGES)
    if (state === 'gone') await pages.delete(path)
    else {
      // Once more, now that nobody cleans up: a release may have thrown some away meanwhile.
      await keepScripts()
      await pages.put(path, toKept(html))
      await dropOldest(pages)
    }
  })
  if (state !== 'good') return
  // In a list, the pictures somebody sees are kept as they load; here all of them are needed.
  if (WORKOUT.test(path) || PLAYER.test(path) || /\/(exercises|lessons)\/[^/]+$/.test(path)) {
    const files = await caches.open(FILES)
    await Promise.all(pictures(html).map((address) => keepFile(files, address).catch(() => {})))
  }
}

const savedAt = (response) => Number(response?.headers.get('x-saved') ?? 0)

async function dropOldest(pages) {
  const keys = await pages.keys()
  if (keys.length <= MOST_PAGES) return
  const aged = await Promise.all(keys.map(async (key) => ({ key, at: savedAt(await pages.match(key)) })))
  aged.sort((a, b) => a.at - b.at)
  await Promise.all(aged.slice(0, keys.length - MOST_PAGES).map(({ key }) => pages.delete(key)))
}

const fetching = new Map()
/** Asks for a page only to keep it. The header tells the server to leave the language cookie alone. */
function take(path) {
  if (!fetching.has(path)) {
    const asked = ++clock
    fetching.set(
      path,
      fetch(path, { headers: { 'x-treyner-save': '1' } })
        .then((response) => keep(path, response, asked))
        .finally(() => fetching.delete(path)),
    )
  }
  return fetching.get(path)
}

async function isFresh(path) {
  const found = await (await caches.open(PAGES)).match(path)
  return Boolean(found) && found.headers.get('x-build') === BUILD && Date.now() - savedAt(found) < FRESH_MS
}

/** A page opened inside the app, which the worker does not see by itself. A workout brings its player, so it can start without a connection. */
async function visited(path) {
  if (!isKept(path)) return
  if (!(await isFresh(path))) await take(path)
  await bringPlayer(path)
}

async function bringPlayer(path) {
  if (WORKOUT.test(path) && (await isFresh(path)) && !(await isFresh(`${path}/play`))) await take(`${path}/play`)
}

// ---- A new release ----

let renewing = null
/** Takes kept pages of an older release again, two at a time, then deletes files no page needs. */
const renew = () => (renewing ??= renewAll().finally(() => (renewing = null)))

async function renewAll() {
  const meta = await caches.open(META)
  if ((await (await meta.match('/build'))?.text()) === BUILD) return
  const pages = await caches.open(PAGES)
  const old = []
  for (const key of await pages.keys()) {
    if ((await pages.match(key))?.headers.get('x-build') !== BUILD) old.push(new URL(key.url).pathname)
  }
  while (old.length > 0) await Promise.all(old.splice(0, 2).map(take))

  await inTurn(() => cleanUp(pages))
  await meta.put('/build', new Response(BUILD))
}

/** Deletes files no page names. Read from the pages themselves: one that could not be taken again keeps its old files. */
async function cleanUp(pages) {
  const needed = new Set()
  for (const cache of [pages, await caches.open(SHELL)]) {
    for (const key of await cache.keys()) {
      const html = (await (await cache.match(key))?.text()) ?? ''
      for (const address of [...staticFiles(html), ...pictures(html)]) needed.add(new URL(address, ORIGIN).href)
    }
  }
  const files = await caches.open(FILES)
  for (const key of await files.keys()) if (!needed.has(key.url)) await files.delete(key)
}

// ---- Answering ----

/** The app on the home screen starts at `/?app=<language>`, which counts until a page has been open in another. */
async function languageToShow(url) {
  const installed = url.searchParams.get('app')
  if (url.pathname !== '/' || !installed) return languageOf(url.pathname)
  const last = await (await caches.open(META)).match('/language')
  return (await last?.text()) ?? installed
}

async function offlinePage(url) {
  const shell = await caches.open(SHELL)
  for (const address of [OFFLINE[await languageToShow(url)] ?? OFFLINE.uz, ...Object.values(OFFLINE)]) {
    const found = await shell.match(address)
    if (found) return found
  }
  return Response.error()
}

/** Never throws: without storage there is just nothing kept. */
const keptPage = (path) =>
  isKept(path)
    ? caches
        .open(PAGES)
        .then((pages) => pages.match(path))
        .catch(() => undefined)
    : Promise.resolve(undefined)

async function answerPage(event, url) {
  const asked = ++clock
  const path = url.pathname
  const network = Promise.resolve(event.preloadResponse).then((early) => early ?? fetch(event.request))
  const stored = network.then(async (response) => {
    // Other pages, and searches, pass straight through. They too say whose app this is now.
    const keeps = !url.search && isKept(path)
    await keep(keeps ? path : '', keeps ? response.clone() : response, asked)
    if (keeps) await bringPlayer(path)
  })
  event.waitUntil(stored.catch(() => {}))

  const kept = await keptPage(path)
  const show = () => (url.search ? Response.redirect(ORIGIN + path, 302) : kept)
  let timer
  const silence = new Promise((resolve) => {
    if (kept) timer = setTimeout(() => resolve(null), SILENCE_MS)
  })
  try {
    const response = await Promise.race([network, silence])
    return response === null || (kept && response.status >= 500) ? show() : response
  } catch {
    return kept ? show() : offlinePage(url)
  } finally {
    clearTimeout(timer)
  }
}

async function answerFile(event, url) {
  const files = await caches.open(FILES).catch(() => null)
  const found = await files?.match(event.request.url)
  if (found) return found
  if (!isPicture(url)) return fetch(event.request)
  try {
    const response = await fetch(event.request.url, { mode: 'cors', credentials: 'omit' })
    if (response.ok && files) event.waitUntil(files.put(event.request.url, response.clone()).catch(() => {}))
    return response
  } catch {
    return Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') {
    if (url.origin === ORIGIN && !url.pathname.startsWith('/auth/')) event.respondWith(answerPage(event, url))
  } else if (url.origin === ORIGIN ? url.pathname.startsWith('/_next/static/') : isPicture(url)) {
    event.respondWith(answerFile(event, url))
  }
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [shell, files] = await Promise.all([caches.open(SHELL), caches.open(FILES)])
      const kept = await Promise.allSettled(
        Object.values(OFFLINE).map(async (path) => {
          // Without cookies, so this page never knows anybody.
          const { state, html } = await read(await fetch(path, { credentials: 'omit', headers: { 'x-treyner-save': '1' } }))
          if (state !== 'good') throw new Error(`Could not keep ${path}`)
          await Promise.all(staticFiles(html).map((address) => keepFile(files, address)))
          await shell.put(path, toKept(html))
        }),
      )
      if (kept.every(({ status }) => status === 'rejected')) throw new Error('No offline page')
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  // Only short work here: pages wait until it is done.
  event.waitUntil(Promise.all([self.registration.navigationPreload?.enable(), self.clients.claim()]))
})

self.addEventListener('message', (event) => {
  const { type, path, language } = event.data ?? {}
  if (type === 'forget') {
    // Counted at once, so an answer on its way is already too late.
    accountSince = ++clock
    event.waitUntil(inTurn(empty).catch(() => {}))
  }
  if (type === 'visited' && language in OFFLINE) {
    event.waitUntil(
      caches
        .open(META)
        .then((meta) => meta.put('/language', new Response(language)))
        .catch(() => {}),
    )
  }
  if (type === 'visited' && typeof path === 'string') {
    event.waitUntil(
      visited(path)
        .catch(() => {})
        .then(renew)
        .catch(() => {}),
    )
  }
})
