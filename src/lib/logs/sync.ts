import { uploadLogs } from './actions'
import { changeOwner, logsOf, markSynced } from './store'
import { GUEST, type LocalLog, type WorkoutLog } from './types'
import { logsToUpload } from './upload-rules'

/** Fired on `window` when logs on this phone changed hands or reached the account. */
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

async function upload(userId: string): Promise<number> {
  const waiting = logsToUpload([...(await logsOf(userId)), ...(await logsOf(GUEST))], userId)
  if (waiting.length === 0) return 0
  // Guest logs become this account's before anything is sent, so they can never end up in another one.
  const guests = waiting.filter((log) => log.owner === GUEST).map((log) => log.id)
  // The empty upload asks whether this account is still the one signed in.
  if (guests.length > 0) {
    if (!(await uploadLogs([], userId))) return 0
    await changeOwner(guests, userId)
  }

  let sent = 0
  try {
    for (let start = 0; start < waiting.length; start += BATCH) {
      const result = await uploadLogs(waiting.slice(start, start + BATCH).map(toWorkoutLog), userId)
      if (!result) break
      await Promise.all(result.stored.map(markSynced))
      sent += result.stored.length
    }
  } finally {
    if (sent > 0 || guests.length > 0) window.dispatchEvent(new Event(SYNCED_EVENT))
  }
  return sent
}

let running: Promise<number> | null = null

/** Sends this account's waiting logs. Quietly gives up without a connection; the next page or `online` event tries again. */
export function syncNow(userId: string): Promise<number> {
  running ??= upload(userId)
    .catch(() => 0)
    .finally(() => {
      running = null
    })
  return running
}
