import { lessonBlocks } from '@/lib/lessons/body'

/** A lesson's words: paragraphs and lists. */
export function LessonBody({ body }: { body: string }) {
  return (
    <div className="flex flex-col gap-4 text-lg break-words">
      {lessonBlocks(body).map((block, index) =>
        block.kind === 'text' ? (
          <p key={index}>{block.text}</p>
        ) : (
          <ul key={index} className="flex list-disc flex-col gap-1 pl-6">
            {block.items.map((item, position) => (
              <li key={position}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}
