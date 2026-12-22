import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { CodeForm } from '@/components/auth/code-form'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { giveCode } from '@/lib/auth/code-actions'
import { requireUser } from '@/lib/auth/require-role'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { textParams } from '@/lib/search-params'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Security.codeTitle')

export const instant = false

export default async function CodePage({ searchParams }: PageProps<'/[locale]/sign-in/code'>) {
  const next = safeNextPath(textParams(await searchParams).next)
  const user = await requireUser(next)
  if (user.code !== 'needed') redirect(next)
  const t = await getTranslations('Security')

  return (
    <>
      <h1 className="text-3xl font-bold">{t('codeTitle')}</h1>
      <p>{t('codeText')}</p>
      <CodeForm action={giveCode} submit={t('continue')} next={next} />
      <p className="text-sm text-muted-foreground">{t('lost')}</p>
      <SignOutButton />
    </>
  )
}
