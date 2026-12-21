import { uploadBody } from '@/lib/body/actions'
import { toBodyEntry } from '@/lib/body/rules'
import { adoptGuestBody, bodyOf, markBodySent } from '@/lib/body/store'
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

async function upload(userId: string) {
  const [guestLogs, guestBody] = await Promise.all([logsOf(GUEST), bodyOf(GUEST)])
  let changed = false
  try {
    // What a guest recorded becomes this account's before anything is sent, so it can never end up in another one.
    if (guestLogs.length > 0 || guestBody.length > 0) {
      // The empty upload asks whether this account is still the one signed in.
      if (!(await uploadLogs([], userId))) return
      await changeOwner(guestLogs.map((log) => log.id), userId)
      await adoptGuestBody(userId)
      changed = true
    }
    for (const batch of batches(logsToUpload(await logsOf(userId), userId))) {
      const result = await uploadLogs(batch.map(toWorkoutLog), userId)
      if (!result) return
      await Promise.all(result.stored.map(markSynced))
      changed ||= result.stored.length > 0
    }
    for (const batch of batches((await bodyOf(userId)).filter((entry) => !entry.synced))) {
      const result = await uploadBody(batch.map(toBodyEntry), userId)
      if (!result) return
      await Promise.all(batch.filter((entry) => result.stored.includes(entry.date)).map(markBodySent))
      changed ||= result.stored.length > 0
    }
  } finally {
    if (changed) window.dispatchEvent(new Event(SYNCED_EVENT))
  }
}

let running: Promise<void> | null = null
let next: string | null = null

async function run() {
  while (next !== null) {
    const userId = next
    next = null
    // Without a connection it quietly gives up; the next page or `online` event tries again.
    await upload(userId).catch(() => {})
  }
  running = null
}

/**
 * Sends what this account still has waiting on the phone. One at a time; a call made meanwhile adds
 * another round, because the round on its way may have missed what was just recorded.
 */
export function syncNow(userId: string): Promise<void> {
  next = userId
  running ??= run()
  return running
}
