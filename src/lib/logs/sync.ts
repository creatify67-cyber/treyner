import { uploadBody } from '@/lib/body/actions'
import { toBodyEntry } from '@/lib/body/rules'
import { adoptGuestBody, bodyOf, markBodySent } from '@/lib/body/store'
import { adoptGuestPlans, answersOf, markAnswersSent, markPlanSent, plansOf } from '@/lib/plans/store'
import { uploadAnswers, uploadPlans } from '@/lib/plans/user-actions'
import { uploadLogs } from './actions'
import { changeOwner, logsOf, markSynced } from './store'
import { GUEST, type LocalLog, type WorkoutLog } from './types'
import { logsToUpload } from './upload-rules'

/** Fired on `window` when something recorded on this phone changed hands or reached the account. */
export const SYNCED_EVENT = 'treyner:synced'

const BATCH = 50
const toWorkoutLog = ({ id, workoutId, title, startedAt, localDate, durationSeconds, kcal, exercises }: LocalLog): WorkoutLog => ({
  id,
  workoutId,
  title,
  startedAt,
  localDate,
  durationSeconds,
  kcal,
  exercises,
})

const batches = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / BATCH) }, (_, index) => list.slice(index * BATCH, (index + 1) * BATCH))

/** Set when something could not be sent and is worth another try. */
let left = false

/** Sends what is waiting, fifty at a time. False when this account is no longer the one signed in. */
async function send<T, S>(
  waiting: T[],
  upload: (batch: T[]) => Promise<{ stored: S[] } | null>,
  mark: (item: T) => Promise<void>,
  key: (item: T) => S,
  changed: () => void,
): Promise<boolean> {
  for (const batch of batches(waiting)) {
    const result = await upload(batch)
    if (!result) return false
    await Promise.all(batch.filter((item) => result.stored.includes(key(item))).map(mark))
    if (result.stored.length > 0) changed()
    if (result.stored.length < batch.length) left = true
  }
  return true
}

const unsent = <T extends { synced: boolean }>(list: T[]) => list.filter((item) => !item.synced)

async function upload(userId: string) {
  let moved = false
  const changed = () => {
    moved = true
  }
  try {
    // What a guest recorded becomes this account's before anything is sent, so it can never end up in another one.
    const [logs, body, plans, answers] = await Promise.all([logsOf(GUEST), bodyOf(GUEST), plansOf(GUEST), answersOf(GUEST)])
    if (logs.length > 0 || body.length > 0 || plans.length > 0 || answers) {
      // The empty upload asks whether this account is still the one signed in.
      if (!(await uploadLogs([], userId))) return
      await changeOwner(logs.map((log) => log.id), userId)
      await adoptGuestBody(userId)
      await adoptGuestPlans(userId)
      changed()
    }

    const going =
      (await send(
        logsToUpload(await logsOf(userId), userId),
        (batch) => uploadLogs(batch.map(toWorkoutLog), userId),
        (log) => markSynced(log.id),
        (log) => log.id,
        changed,
      )) &&
      (await send(
        unsent(await bodyOf(userId)),
        (batch) => uploadBody(batch.map(toBodyEntry), userId),
        markBodySent,
        (entry) => entry.date,
        changed,
      )) &&
      (await send(unsent(await plansOf(userId)), (batch) => uploadPlans(batch, userId), markPlanSent, (plan) => plan.id, changed))
    const mine = await answersOf(userId)
    if (going && mine && !mine.synced && (await uploadAnswers(mine, userId))?.stored) {
      await markAnswersSent(mine)
      changed()
    }
  } finally {
    if (moved) window.dispatchEvent(new Event(SYNCED_EVENT))
  }
}

let running: Promise<void> | null = null
let next: string | null = null

/** Phones say they are online before anything can be reached, so one try is not enough. */
const PAUSES_MS = [2_000, 5_000, 15_000, 30_000, 60_000]
let tries = 0
let timer: ReturnType<typeof setTimeout> | undefined

async function run() {
  let last = ''
  while (next !== null) {
    last = next
    next = null
    left = false
    await upload(last).catch(() => {
      left = true
    })
  }
  running = null
  // Without a connection there is nothing to wait for here: the `online` event or the next page tries again.
  if (left && navigator.onLine && tries < PAUSES_MS.length) {
    timer = setTimeout(() => begin(last), PAUSES_MS[tries])
    tries += 1
  }
}

function begin(userId: string): Promise<void> {
  next = userId
  running ??= run()
  return running
}

/**
 * Sends what this account still has waiting on the phone. One at a time; a call made meanwhile adds
 * another round, because the round on its way may have missed what was just recorded. What could not
 * be sent is tried again a few times while the page stays open.
 */
export function syncNow(userId: string): Promise<void> {
  // Somebody asked, so the tries start again.
  clearTimeout(timer)
  tries = 0
  return begin(userId)
}
