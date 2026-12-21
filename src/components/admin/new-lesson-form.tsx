'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import type { SaveProblem } from '@/lib/exercises/types'
import { createLesson } from '@/lib/lessons/actions'

export function NewLessonForm() {
  const t = useTranslations('Admin')
  const problem = useTranslations('SaveProblem')
  const router = useRouter()
  const [slug, setSlug] = useState('')
  const [failed, setFailed] = useState<SaveProblem | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        start(async () => {
          const result = await createLesson({ slug }).catch(() => ({ ok: false, reason: 'invalid' }) as const)
          if (result.ok) router.push(`/admin/lessons/${result.id}`)
          else start(() => setFailed(result.reason))
        })
      }}
    >
      <TextField
        label={t('slug')}
        hint={t('slugHint')}
        value={slug}
        maxLength={80}
        required
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setSlug(event.target.value)
          setFailed(null)
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={pending}>
          {t('create')}
        </Button>
        {failed && (
          <p role="alert" className="text-destructive">
            {problem(failed)}
          </p>
        )}
      </div>
    </form>
  )
}
