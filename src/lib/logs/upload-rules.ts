import { GUEST, type LocalLog } from './types'

/**
 * What this phone should send for the signed-in person: their own unsent logs, and logs made as a
 * guest, which then become theirs. Logs of other accounts on this phone are never sent.
 */
export const logsToUpload = (logs: LocalLog[], userId: string) =>
  logs.filter((log) => !log.synced && (log.owner === userId || log.owner === GUEST))
