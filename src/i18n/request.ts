import { hasLocale } from 'next-intl'
import { getRequestConfig } from 'next-intl/server'
import { notFound } from 'next/navigation'
import * as rootParams from 'next/root-params'
import { getSettings } from '@/lib/settings/queries'
import { withTexts } from '@/lib/settings/texts'
import { routing } from './routing'

export default getRequestConfig(async ({ locale }) => {
  // Server Actions and Route Handlers cannot read root params, so they pass a locale.
  const requested = locale ?? (await rootParams.locale())
  if (!hasLocale(routing.locales, requested)) notFound()

  const [messages, { texts }] = await Promise.all([import(`../../messages/${requested}.json`), getSettings()])
  return {
    locale: requested,
    messages: withTexts(messages.default, texts[requested]),
    timeZone: 'Asia/Tashkent',
  }
})
