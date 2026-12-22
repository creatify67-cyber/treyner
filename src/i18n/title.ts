import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { pickText } from '@/lib/content/filters'
import type { Locale } from './routing'

type Translate = Awaited<ReturnType<typeof getTranslations<never>>>

/** A page's own title in the browser and for screen readers, from the message files. */
export const titled = (key: Parameters<Translate>[0]) => async (): Promise<Metadata> => ({ title: (await getTranslations())(key) })

/** The same for a page about one workout, exercise, plan or lesson. Without texts the app's name stays. */
export async function titleFrom<T extends { title: string } | { name: string }>(texts: Partial<Record<Locale, T>> | undefined): Promise<Metadata> {
  const text = texts && pickText(texts, (await getLocale()) as Locale)
  return text ? { title: 'title' in text ? text.title : text.name } : {}
}
