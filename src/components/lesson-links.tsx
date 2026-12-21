import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { lessonBlocks } from '@/lib/lessons/body'
import type { PublicLesson } from '@/lib/lessons/types'

/** Lessons to open, each with its first words. */
export function LessonLinks({ lessons, locale }: { lessons: PublicLesson[]; locale: Locale }) {
  return (
    <ul className="flex flex-col gap-3">
      {lessons.map((lesson) => {
        const text = pickText(lesson.texts, locale)
        const first = lessonBlocks(text?.body ?? '').find((block) => block.kind === 'text')
        return (
          <li key={lesson.id}>
            <Link href={`/lessons/${lesson.slug}`} aria-label={text?.title} className="flex flex-col gap-1 rounded-xl border bg-card p-4 hover:bg-muted">
              <span className="text-lg font-semibold">{text?.title ?? lesson.slug}</span>
              {first && <span className="line-clamp-2 text-muted-foreground">{first.text}</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
