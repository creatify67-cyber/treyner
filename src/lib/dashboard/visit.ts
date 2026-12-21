import { localDate } from '@/lib/player/local-date'
import { noteVisit } from './actions'

const KEY = 'treyner:visited'

/** Sends today's visit once a day from each phone. Without storage or a connection it just asks again. */
export async function visitToday(owner: string) {
  const day = localDate(new Date())
  const visit = `${owner} ${day}`
  try {
    if (localStorage.getItem(KEY) === visit) return
  } catch {}
  if (!(await noteVisit(day, owner).catch(() => false))) return
  try {
    localStorage.setItem(KEY, visit)
  } catch {}
}
