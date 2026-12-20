import { useTranslations } from 'next-intl'
import type { TranslationState } from '@/lib/exercises/translation-status'
import type { ContentStatus } from '@/lib/exercises/types'

const base = 'inline-block rounded-md px-2 py-0.5 text-sm whitespace-nowrap'
const good = 'bg-primary text-primary-foreground'
const waiting = 'bg-muted text-foreground'
const missing = 'border text-muted-foreground'

export function StatusBadge({ status, testId = 'exercise-status' }: { status: ContentStatus; testId?: string }) {
  const t = useTranslations('Admin')
  return (
    <span data-testid={testId} className={`${base} ${status === 'published' ? good : waiting}`}>
      {t(status)}
    </span>
  )
}

export function TextStateBadge({ state, language }: { state: TranslationState; language?: string }) {
  const t = useTranslations('TextState')
  const look = state === 'reviewed' ? good : state === 'missing' ? missing : waiting
  return (
    <span className={`${base} ${look}`}>
      {language && <span lang="en">{language.toUpperCase()}: </span>}
      {t(state)}
    </span>
  )
}
