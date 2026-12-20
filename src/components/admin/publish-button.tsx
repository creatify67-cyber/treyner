'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { setPublished } from '@/lib/exercises/actions'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'

type Props = {
  id: string
  published: boolean
  ready: boolean
  /** Exercises by default. */
  action?: (id: string, published: boolean) => Promise<SaveResult>
  /** What publishing still needs. */
  help?: string
}

export function PublishButton({ id, published, ready, action = setPublished, help }: Props) {
  const t = useTranslations('Admin')
  const problem = useTranslations('SaveProblem')
  const [failed, setFailed] = useState<SaveProblem | null>(null)
  const [pending, start] = useTransition()

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant={published ? 'outline' : 'default'}
        className="h-11 px-4 text-base"
        disabled={pending || (!published && !ready)}
        onClick={() =>
          start(async () => {
            const result = await action(id, !published).catch(() => ({ ok: false, reason: 'invalid' }) as const)
            start(() => setFailed(result.ok ? null : result.reason))
          })
        }
      >
        {published ? t('unpublish') : t('publish')}
      </Button>
      {failed ? (
        <p role="alert" className="text-destructive">
          {problem(failed)}
        </p>
      ) : (
        !published && !ready && <p className="text-muted-foreground">{help ?? t('publishHelp')}</p>
      )}
    </div>
  )
}
