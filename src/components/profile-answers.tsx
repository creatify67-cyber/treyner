'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { equipmentName } from '@/components/admin/equipment'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import { usePhone } from '@/lib/logs/use-phone'
import { editedLater } from '@/lib/merge'
import { answersOf } from '@/lib/plans/store'
import type { SavedAnswers } from '@/lib/plans/types'

/** What the person answered, from the account or this phone, whichever is newer. */
export function ProfileAnswers({ owner, answers: account }: { owner: string; answers: SavedAnswers | null }) {
  const t = useTranslations('Profile')
  const home = useTranslations('Home')
  const goals = useTranslations('Goal')
  const levels = useTranslations('Level')
  const areas = useTranslations('BodyArea')
  const equipment = useTranslations('Equipment')
  const format = useFormat()
  const { items: phone } = usePhone(owner, answersOf, null)
  const answers = phone && (!account || editedLater(phone, account) > 0) ? phone : account

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t('answers')}</h2>
      {answers ? (
        <dl className="flex flex-col">
          <Line label={t('goal')}>{goals(answers.goal)}</Line>
          <Line label={t('level')}>{levels(answers.level)}</Line>
          <Line label={t('daysAWeek')}>{answers.daysPerWeek}</Line>
          <Line label={t('focus')}>{answers.focusAreas.length === 0 ? t('wholeBody') : format.list(answers.focusAreas.map((area) => areas(area)))}</Line>
          <Line label={t('equipment')}>
            {answers.equipment.length === 0 ? t('none') : format.list(answers.equipment.map((item) => equipmentName(equipment, item)))}
          </Line>
        </dl>
      ) : (
        <p>{home('noPlanText')}</p>
      )}
      <Link href="/start" className="flex h-12 items-center justify-center rounded-xl border text-base hover:bg-muted">
        {answers ? t('change') : home('makePlan')}
      </Link>
    </section>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}
