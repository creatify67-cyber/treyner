import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import { Onest } from 'next/font/google'
import { InlineScript } from '@/components/inline-script'
import { themeScript } from '@/components/theme'
import { ThemeSync } from '@/components/theme-sync'
import { routing } from '@/i18n/routing'
import '../globals.css'

const onest = Onest({ variable: '--font-onest', subsets: ['latin', 'cyrillic'] })

export const viewport: Viewport = { colorScheme: 'light dark' }

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('App')
  return { title: t('name'), description: t('description') }
}

export default async function LocaleLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <html
      lang={await getLocale()}
      className={`${onest.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body className="min-h-full">
        <NextIntlClientProvider>
          <ThemeSync />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
