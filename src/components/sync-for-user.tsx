import { getCurrentUser } from '@/lib/auth/current-user'
import { SyncLogs } from './sync-logs'

/** Needs the session, so it belongs inside <Suspense>. */
export async function SyncForUser() {
  const user = await getCurrentUser()
  return user && <SyncLogs owner={user.id} />
}
