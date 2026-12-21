'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { Locale } from '@/i18n/routing'
import type { AppText } from '@/lib/settings/texts'
import type { Settings } from '@/lib/settings/types'
import { EditorTabs } from './editor-tabs'
import { SettingsGeneralForm } from './settings-general-form'
import { SettingsTextsForm } from './settings-texts-form'
import { StaffCodeSwitch } from './staff-code-switch'

type Props = {
  settings: Settings
  version: string
  builtIn: Record<Locale, Record<AppText, string>>
  staffCodeRequired: boolean
  gaveCode: boolean
}

export function SettingsEditor({ settings, version: first, builtIn, staffCodeRequired, gaveCode }: Props) {
  const t = useTranslations('Settings')
  const security = useTranslations('Security')
  // All three save the same row, so they share its version.
  const version = useState<string | null>(first)

  return (
    <EditorTabs
      first="general"
      tabs={[
        { id: 'general', label: t('general'), panel: <SettingsGeneralForm settings={settings} version={version} /> },
        { id: 'texts', label: t('texts'), panel: <SettingsTextsForm texts={settings.texts} builtIn={builtIn} version={version} /> },
        {
          id: 'codes',
          label: security('title'),
          panel: <StaffCodeSwitch required={staffCodeRequired} gaveCode={gaveCode} version={version} />,
        },
      ]}
    />
  )
}
