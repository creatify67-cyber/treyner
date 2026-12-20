'use client'

import { useTranslations } from 'next-intl'
import { useState, type KeyboardEvent } from 'react'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { translationStatus } from '@/lib/exercises/translation-status'
import type { Exercise } from '@/lib/exercises/types'
import { oneOf } from '@/lib/search-params'
import { ExerciseForm, type Section } from './exercise-form'
import { PublishButton } from './publish-button'
import { StatusBadge } from './status-badge'
import { TranslationForm } from './translation-form'

const sections = ['details', 'muscles', 'art'] as const satisfies Section[]
const tabs = [...sections, ...routing.locales] as const

type Props = { exercise: Exercise; name: string; firstTab?: string; supabaseUrl: string }

export function ExerciseEditor({ exercise, name, firstTab, supabaseUrl }: Props) {
  const t = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  const [tab, setTab] = useState(oneOf(tabs, firstTab) ?? 'details')
  const [section, setSection] = useState<Section>(oneOf(sections, tab) ?? 'details')

  const published = exercise.status === 'published'
  const ready =
    exercise.art_source !== null &&
    exercise.art_source !== 'free-exercise-db' &&
    exercise.art_frames.length > 0 &&
    routing.locales.every((language) => translationStatus(exercise.translations[language] ?? null) === 'reviewed')

  const open = (next: (typeof tabs)[number]) => {
    setTab(next)
    setSection(oneOf(sections, next) ?? section)
  }
  const moveWithArrows = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]
    open(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/exercises" className="self-start text-primary underline underline-offset-4">
        {t('exercises')}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{name}</h1>
        <StatusBadge status={exercise.status} />
      </div>
      <PublishButton id={exercise.id} published={published} ready={ready} />

      <div role="tablist" className="flex flex-wrap gap-1 border-b" onKeyDown={moveWithArrows}>
        {tabs.map((item) => (
          <button
            key={item}
            id={`tab-${item}`}
            type="button"
            role="tab"
            aria-selected={item === tab}
            aria-controls={`panel-${sections.includes(item as Section) ? 'exercise' : item}`}
            tabIndex={item === tab ? 0 : -1}
            onClick={() => open(item)}
            className="-mb-px border-b-2 border-transparent px-4 py-3 text-muted-foreground hover:text-foreground aria-selected:border-primary aria-selected:text-foreground"
          >
            {oneOf(sections, item) ? t(item as Section) : languages(item as (typeof routing.locales)[number])}
          </button>
        ))}
      </div>

      {/* Every panel stays mounted, so switching tabs never loses what was typed. */}
      <div role="tabpanel" id="panel-exercise" aria-labelledby={`tab-${section}`} hidden={tab !== section}>
        <ExerciseForm exercise={exercise} name={name} section={section} supabaseUrl={supabaseUrl} />
      </div>
      {routing.locales.map((language) => (
        <div
          key={language}
          role="tabpanel"
          id={`panel-${language}`}
          aria-labelledby={`tab-${language}`}
          hidden={tab !== language}
        >
          <TranslationForm
            exerciseId={exercise.id}
            language={language}
            text={exercise.translations[language]}
            english={language === 'en' ? undefined : exercise.translations.en}
            published={published}
          />
        </div>
      ))}
    </div>
  )
}
