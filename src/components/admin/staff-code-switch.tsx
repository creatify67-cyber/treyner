'use client'

import { useTranslations } from 'next-intl'
import { SureButton } from '@/components/sure-button'
import { Link } from '@/i18n/navigation'
import { setStaffCodeRequired } from '@/lib/settings/actions'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'

type Props = {
  required: boolean
  /** True when this admin signed in with a code, so they can get back in afterwards. */
  gaveCode: boolean
  version: SharedVersion
}

/** Asks every editor and admin for a sign-in code, or stops asking. */
export function StaffCodeSwitch({ required, gaveCode, version }: Props) {
  const t = useTranslations('Settings')
  const security = useTranslations('Security')
  const { save, ...progress } = useSave(null, version)

  return (
    <div className="flex max-w-2xl flex-col items-start gap-4">
      <p>{t('codeIntro')}</p>
      <p className="font-semibold">{required ? t('codeOn') : t('codeOff')}</p>
      <SureButton
        key={String(required)}
        label={required ? t('codeStop') : t('codeAsk')}
        sure={required ? t('codeStopSure') : t('codeAskSure')}
        keep={t('cancel')}
        disabled={progress.saving || (!required && !gaveCode)}
        onSure={() => save(() => setStaffCodeRequired(!required))}
      />
      {!required && !gaveCode && <p className="text-muted-foreground">{t('codeFirst')}</p>}
      <SaveMessage {...progress} />
      <p className="text-sm text-muted-foreground">{t('codeLost')}</p>
      <Link href="/security" className="text-primary underline underline-offset-4">
        {security('title')}
      </Link>
    </div>
  )
}
