'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import { createAnnouncement } from '@/lib/announcements/actions'
import type { SaveProblem } from '@/lib/exercises/types'

export function NewAnnouncementButton() {
  const t = useTranslations('Announcements')
  const problem = useTranslations('SaveProblem')
  const router = useRouter()
  const [failed, setFailed] = useState<SaveProblem | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        className="h-11 px-4 text-base"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await createAnnouncement().catch(() => ({ ok: false, reason: 'invalid' }) as const)
            if (result.ok) router.push(`/admin/announcements/${result.id}`)
            else start(() => setFailed(result.reason))
          })
        }
      >
        {t('new')}
      </Button>
      {failed && (
        <p role="alert" className="text-destructive">
          {problem(failed)}
        </p>
      )}
    </div>
  )
}
