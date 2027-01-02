import { getTranslations } from 'next-intl/server'
import { ConnectTraining } from '@/components/connect-training'
import { requireUser } from '@/lib/auth/require-role'
import { createServerSupabase } from '@/lib/supabase/server'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Connect.title')

export const instant = false

/** Not linked from the app: the Three Stops site sends its owner here. */
export default async function ConnectPage() {
  const user = await requireUser()
  const [t, supabase] = await Promise.all([getTranslations('Connect'), createServerSupabase()])
  const { data } = await supabase.from('training_links').select('created_at').eq('user_id', user.id).maybeSingle()

  return (
    <>
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <p>{t('what')}</p>
      <p className="text-muted-foreground">{t('not')}</p>
      <ConnectTraining connected={Boolean(data)} />
    </>
  )
}
