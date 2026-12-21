export type LessonBlock = { kind: 'text'; text: string } | { kind: 'list'; items: string[] }

/** Splits a lesson's text: an empty line starts a new paragraph, and lines that start with "- " are a list. */
export function lessonBlocks(body: string): LessonBlock[] {
  const blocks: LessonBlock[] = []
  let open = false
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim()
    const last = open ? blocks.at(-1) : undefined
    const item = /^-\s+(.+)$/.exec(line)?.[1]
    open = line !== ''
    if (!line) continue
    if (item && last?.kind === 'list') last.items.push(item)
    else if (item) blocks.push({ kind: 'list', items: [item] })
    else if (last?.kind === 'text') last.text += ` ${line}`
    else blocks.push({ kind: 'text', text: line })
  }
  return blocks
}
