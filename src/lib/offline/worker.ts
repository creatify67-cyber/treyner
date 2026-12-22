// The page's side of the service worker in public/sw.js.

const PAGES = 'treyner-pages'

/** Storage and workers can be missing, as in some private windows and inside other apps. */
const supported = () => process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator && 'caches' in window

export async function registerWorker() {
  if (!supported()) return
  await navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD}`, { updateViaCache: 'none' })
}

/** Has the open page kept for later. The worker decides whether it is one it keeps. */
export async function keepThisPage() {
  if (!supported()) return
  const { active } = await navigator.serviceWorker.ready
  active?.postMessage({ type: 'visited', path: window.location.pathname, language: document.documentElement.lang })
}

/** Opens `next` afresh after signing in or out, with nothing kept from the account before. */
export async function openAs(next: string) {
  try {
    if (supported()) {
      navigator.serviceWorker.controller?.postMessage({ type: 'forget' })
      await caches.delete(PAGES)
    }
  } catch {
    // Nothing is kept where storage is off.
  }
  window.location.replace(next)
}

export type SavedWorkout = { path: string; title: string }

/** Workouts kept on this phone in the language of `prefix` ('' for Uzbek), newest first, and whether the library is there too. */
export async function savedPages(prefix: string): Promise<{ workouts: SavedWorkout[]; library: boolean }> {
  if (!('caches' in window)) return { workouts: [], library: false }
  const pages = await caches.open(PAGES)
  const found = await Promise.all(
    (await pages.keys()).map(async (key) => {
      const response = await pages.match(key)
      const title = decodeURIComponent(response?.headers.get('x-title') ?? '')
      return { path: new URL(key.url).pathname, title: title.replace(/ · [^·]*$/, ''), at: Number(response?.headers.get('x-saved')) }
    }),
  )
  const paths = new Set(found.map(({ path }) => path))
  return {
    // Only those whose player is there as well: the others could not be started.
    workouts: found
      .filter(({ path }) => path.startsWith(`${prefix}/workouts/`) && paths.has(`${path}/play`))
      .sort((a, b) => b.at - a.at)
      .map(({ path, title }) => ({ path, title })),
    library: paths.has(`${prefix}/workouts`),
  }
}
