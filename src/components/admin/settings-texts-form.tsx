'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { routing, type Locale } from '@/i18n/routing'
import { saveTexts } from '@/lib/settings/actions'
import { appTexts, MAX_TEXT, type AppText } from '@/lib/settings/texts'
import type { Settings } from '@/lib/settings/types'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'

type Props = {
  texts: Settings['texts']
  /** The built-in texts, shown where nothing was written. */
  builtIn: Record<Locale, Record<AppText, string>>
  version: SharedVersion
}

/** Message names cannot hold a dot. */
type Label<T extends string> = T extends `${infer A}.${infer B}` ? `${A}-${B}` : never
const labelOf = (key: AppText) => key.replace('.', '-') as Label<AppText>

export function SettingsTextsForm({ texts, builtIn, version }: Props) {
  const t = useTranslations('Settings')
  const admin = useTranslations('Admin')
  const names = useTranslations('AppText')
  const languages = useTranslations('LanguageName')
  const { save, edited, ...progress } = useSave(null, version)
  const [draft, setDraft] = useState(texts)

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save((current) => saveTexts(draft, current ?? ''))
      }}
    >
      <p className="max-w-3xl text-muted-foreground">{t('textsHint')}</p>
      {appTexts.map((key) => (
        <fieldset key={key} className="border-b pb-6">
          <legend className="mb-2 font-semibold">{names(labelOf(key))}</legend>
          <div className="grid gap-3 lg:grid-cols-3">
            {routing.locales.map((locale) => (
              <TextField
                key={locale}
                label={languages(locale)}
                lang={locale}
                value={draft[locale]?.[key] ?? ''}
                placeholder={builtIn[locale][key]}
                // Longer than the field: written out below it as well.
                hint={builtIn[locale][key].length > 34 ? builtIn[locale][key] : undefined}
                maxLength={MAX_TEXT}
                onChange={(event) => {
                  setDraft({ ...draft, [locale]: { ...draft[locale], [key]: event.target.value } })
                  edited()
                }}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {admin('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
