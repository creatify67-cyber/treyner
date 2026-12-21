import { getTranslations } from 'next-intl/server'
import { SettingsEditor } from '@/components/admin/settings-editor'
import { routing, type Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { getSettingsForAdmin } from '@/lib/settings/queries'
import { appTexts, type AppText } from '@/lib/settings/texts'
import { createServerSupabase } from '@/lib/supabase/server'

export const instant = false

/** The texts from the message files, before any change made here. */
async function builtInTexts(locale: Locale) {
  const messages: Record<string, Record<string, string>> = (await import(`../../../../../messages/${locale}.json`)).default
  return Object.fromEntries(
    appTexts.map((key) => {
      const [section, name] = key.split('.')
      return [key, messages[section][name]]
    }),
  ) as Record<AppText, string>
}

export default async function SettingsPage() {
  await requireRole(['admin'])
  const supabase = await createServerSupabase()
  const [t, { settings, staffCodeRequired, version }, level, texts] = await Promise.all([
    getTranslations('Settings'),
    getSettingsForAdmin(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    Promise.all(routing.locales.map(async (locale) => [locale, await builtInTexts(locale)] as const)),
  ])

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <SettingsEditor
        settings={settings}
        version={version}
        builtIn={Object.fromEntries(texts) as Record<Locale, Record<AppText, string>>}
        staffCodeRequired={staffCodeRequired}
        gaveCode={level.data?.currentLevel === 'aal2'}
      />
    </div>
  )
}
