import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { AllowApp } from '@/components/allow-app'
import { ConnectTraining } from '@/components/connect-training'
import { labelOf } from '@/lib/auth/current-user'
import { requireUser } from '@/lib/auth/require-role'
import { hasTrainingCode, readRequest } from '@/lib/connect/apps'
import { textParams } from '@/lib/search-params'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Connect.title')

export const instant = false

/**
 * Supabase sends people here with `authorization_id` when another app asks to sign in with Treyner.
 * Without it this is the older page, where the Three Stops site sends its owner for a code.
 */
export default async function ConnectPage({ searchParams }: PageProps<'/[locale]/connect'>) {
  const { authorization_id: id, failed } = textParams(await searchParams)
  const user = await requireUser()

  if (id) {
    const request = await readRequest(id)
    if (request.kind === 'known') redirect(request.address)
    if (request.kind === 'gone') return <Gone />
    return <AllowApp id={id} app={request.app.name} returnsTo={request.returnsTo} account={labelOf(user)} failed={Boolean(failed)} />
  }

  const [t, connected] = await Promise.all([getTranslations('Connect'), hasTrainingCode(user.id)])
  return (
    <>
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <p>{t('what')}</p>
      <p className="text-muted-foreground">{t('not')}</p>
      <ConnectTraining connected={connected} />
    </>
  )
}

/** Supabase keeps a request for a few minutes only. */
async function Gone() {
  const t = await getTranslations('Allow')
  return (
    <>
      <h1 className="text-3xl font-bold">{t('goneTitle')}</h1>
      <p>{t('gone')}</p>
    </>
  )
}
