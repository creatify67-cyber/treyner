import { readFileSync } from 'node:fs'
import { mergeSources } from '../src/lib/import/merge.ts'
import { validateImport } from '../src/lib/import/validate.ts'

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))

/** Reads both sources and stops if anything is wrong with them. */
export function loadImport() {
  const repDb = read('data/repdb/free.json')
  const launch: string[] = read('data/launch-exercises.json')
  const items = mergeSources(
    Array.isArray(repDb) ? repDb : repDb.exercises,
    read('data/free-exercise-db.json'),
    read('data/exercise-aliases.json'),
    read('data/reversed-frames.json'),
  )
  const problems = validateImport(items, launch)
  if (problems.length > 0) throw new Error(`The import has problems:\n- ${problems.join('\n- ')}`)
  return { items: items.map((item) => ({ ...item, forLaunch: launch.includes(item.slug) })), launch }
}
