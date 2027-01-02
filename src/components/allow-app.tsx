import { getLocale, getTranslations } from 'next-intl/server'
import { FormButton } from '@/components/form-button'
import { answerApp } from '@/lib/connect/actions'

type Props = { id: string; app: string; returnsTo: string; account: string; failed: boolean }

/** "Sign in with Treyner" as the person sees it: who asks, what they would see, and three answers. */
export async function AllowApp({ id, app, returnsTo, account, failed }: Props) {
  const [t, locale] = await Promise.all([getTranslations('Allow'), getLocale()])
  return (
    <>
      <h1 className="text-3xl font-bold">{t('title', { app })}</h1>
      {failed && (
        <p role="alert" className="text-destructive">
          {t('failed')}
        </p>
      )}
      <p className="text-muted-foreground">{t('account', { account })}</p>
      <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">{t('ifShared')}</h2>
        <ul className="list-disc pl-5">
          {(['days', 'muscles', 'goal'] as const).map((item) => (
            <li key={item}>{t(item)}</li>
          ))}
        </ul>
      </section>
      <p>{t('always', { app })}</p>
      <p className="text-sm text-muted-foreground">{t('never')}</p>
      <form action={answerApp} className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="request" value={id} />
        <FormButton name="answer" value="share" className="h-14 text-base whitespace-normal">
          {t('share')}
        </FormButton>
        <FormButton name="answer" value="only" variant="outline" className="h-14 text-base whitespace-normal">
          {t('only')}
        </FormButton>
        <FormButton name="answer" value="no" variant="link" className="h-11 text-base">
          {t('no')}
        </FormButton>
      </form>
      <p className="text-sm text-muted-foreground">{t('later', { site: returnsTo })}</p>
    </>
  )
}
