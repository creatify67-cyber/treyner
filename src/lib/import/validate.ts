import type { ImportedExercise } from './types.ts'

const repeated = (items: string[]) => [
  ...new Set(items.filter((item, index) => items.indexOf(item) !== index)),
]

/** Everything wrong with an import. An empty list means it is safe to run. */
export function validateImport(items: ImportedExercise[], launch: string[]): string[] {
  const bySlug = new Map(items.map((item) => [item.slug, item]))
  const problems = repeated(items.map((item) => item.slug)).map((slug) => `duplicate slug: ${slug}`)

  if (items.length < 800) {
    problems.push(`only ${items.length} exercises, expected at least 800`)
  }
  for (const slug of repeated(launch)) problems.push(`launch exercise listed twice: ${slug}`)
  for (const slug of new Set(launch)) {
    const item = bySlug.get(slug)
    if (!item) problems.push(`launch exercise missing: ${slug}`)
    else if (item.artSource !== 'repdb') problems.push(`launch exercise has no RepDB art: ${slug}`)
    else if (!item.isHold && item.artFrames.length < 2) {
      problems.push(`launch exercise needs two frames: ${slug}`)
    }
  }
  return problems
}
