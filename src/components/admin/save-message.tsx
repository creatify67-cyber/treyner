import { useTranslations } from 'next-intl'
import type { useSave } from './use-save'

type Props = Pick<ReturnType<typeof useSave>, 'outcome' | 'dirty' | 'saving'>

export function SaveMessage({ outcome, dirty, saving }: Props) {
  const t = useTranslations('Admin')
  const problem = useTranslations('SaveProblem')

  if (outcome && outcome !== 'saved') {
    return (
      <p role="alert" data-testid="save-message" className="text-destructive">
        {problem(outcome)}
      </p>
    )
  }
  const text = saving ? t('saving') : dirty ? t('unsaved') : outcome === 'saved' ? t('saved') : ''
  return (
    <p role="status" data-testid="save-message" className="min-h-6 text-muted-foreground">
      {text}
    </p>
  )
}
