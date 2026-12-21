'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { SelectField } from '@/components/select-field'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { saveAnnouncement } from '@/lib/announcements/actions'
import { audiences, type AdminAnnouncement, type Audience } from '@/lib/announcements/types'
import { toTashkent } from '@/lib/tashkent'
import { SaveMessage } from './save-message'
import { useSave } from './use-save'

/** Who sees it, and from when until when. */
export function AnnouncementDetailsForm({ announcement }: { announcement: AdminAnnouncement }) {
  const t = useTranslations('Announcements')
  const admin = useTranslations('Admin')
  const { save, edited, ...progress } = useSave(announcement.updated_at)
  const [draft, setDraft] = useState({
    audience: announcement.audience,
    startsAt: toTashkent(announcement.starts_at),
    endsAt: announcement.ends_at ? toTashkent(announcement.ends_at) : '',
  })
  const backwards = draft.endsAt !== '' && draft.endsAt <= draft.startsAt
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!backwards) save((version) => saveAnnouncement({ id: announcement.id, ...draft }, version ?? ''))
      }}
    >
      <SelectField
        testId="audience"
        label={t('audience')}
        value={draft.audience}
        options={audiences.map((value) => ({ value, label: t(value) }))}
        onChange={(value) => change({ audience: value as Audience })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('from')}
          hint={t('tashkent')}
          type="datetime-local"
          required
          value={draft.startsAt}
          onChange={(event) => change({ startsAt: event.target.value })}
        />
        <TextField
          label={t('until')}
          hint={t('untilHint')}
          type="datetime-local"
          value={draft.endsAt}
          error={backwards ? t('backwards') : undefined}
          onChange={(event) => change({ endsAt: event.target.value })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {admin('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
