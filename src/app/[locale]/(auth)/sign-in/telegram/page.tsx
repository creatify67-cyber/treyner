import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { TelegramIcon } from '@/components/auth/brand-icons'
import { TelegramCode } from '@/components/auth/telegram-code'
import { buttonVariants } from '@/components/ui/button'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { titled } from '@/i18n/title'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { textParams } from '@/lib/search-params'
import { BOT } from '@/lib/telegram/config'
import { REQUEST_COOKIE, requestOf, startOf } from '@/lib/telegram/request'
import { cn } from '@/lib/utils'

export const generateMetadata = titled('TelegramSignIn.title')

export const instant = false

/** First the bot, then the code it sends. This page stays open behind Telegram, so it also works in the app on the home screen. */
export default async function TelegramPage({ searchParams }: PageProps<'/[locale]/sign-in/telegram'>) {
  const [t, locale, store, params] = await Promise.all([getTranslations('TelegramSignIn'), getLocale(), cookies(), searchParams])
  const { next, adding } = textParams(params)
  const secret = store.get(REQUEST_COOKIE)?.value
  // Left open too long, or opened from a link: the button on the page before starts anew.
  if (!secret) redirect(getPathname({ href: adding ? '/profile' : { pathname: '/sign-in', query: next ? { next: safeNextPath(next) } : {} }, locale: locale as Locale }))

  return (
    <>
      <h1 className="text-3xl font-bold">{t(adding ? 'titleAdd' : 'title')}</h1>
      <ol className="flex flex-col gap-6">
        <li className="flex flex-col gap-3">
          <p>{t('step1')}</p>
          <a
            href={`https://t.me/${BOT}?start=${startOf(locale as Locale, requestOf(secret))}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants(), 'h-14 w-full gap-3 text-lg')}
          >
            <TelegramIcon />
            {t('open')}
          </a>
        </li>
        <li className="flex flex-col gap-3">
          <p>{t('step2')}</p>
          <TelegramCode next={safeNextPath(next)} adding={Boolean(adding)} />
        </li>
      </ol>
      <p className="text-sm text-muted-foreground">{t('again')}</p>
    </>
  )
}
