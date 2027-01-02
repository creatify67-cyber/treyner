'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { saveGeneral } from '@/lib/settings/actions'
import { featureFlags, signInFlags, type GeneralSettings } from '@/lib/settings/types'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'

export function SettingsGeneralForm({ settings, version }: { settings: GeneralSettings; version: SharedVersion }) {
  const t = useTranslations('Settings')
  const admin = useTranslations('Admin')
  const { save, edited, ...progress } = useSave(null, version)
  const [rest, setRest] = useState(String(settings.defaultRestSeconds))
  const [flags, setFlags] = useState(settings.flags)

  return (
    <form
      className="flex max-w-2xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save((current) => saveGeneral({ defaultRestSeconds: rest.trim() === '' ? NaN : Number(rest), flags }, current ?? ''))
      }}
    >
      <div className="max-w-xs">
        <TextField
          label={t('rest')}
          hint={t('restHint')}
          type="number"
          inputMode="numeric"
          min={0}
          max={300}
          required
          value={rest}
          onChange={(event) => {
            setRest(event.target.value)
            edited()
          }}
        />
      </div>
      {([['features', featureFlags], ['signIn', signInFlags]] as const).map(([group, names]) => (
      <fieldset key={group} className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-semibold">{t(group)}</legend>
        {names.map((name) => (
          <div key={name}>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={flags[name]}
                aria-describedby={`flag-${name}`}
                onChange={(event) => {
                  setFlags({ ...flags, [name]: event.target.checked })
                  edited()
                }}
              />
              {t(name)}
            </label>
            <p id={`flag-${name}`} className="text-sm text-muted-foreground">
              {t(`${name}Hint`)}
            </p>
          </div>
        ))}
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
