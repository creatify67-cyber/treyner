import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { Suspense } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'
import { Onest } from 'next/font/google'
import { InlineScript } from '@/components/inline-script'
import { offerScript } from '@/lib/install/offer'
import { THEME_COLORS, themeScript } from '@/components/theme'
import { KeepOffline } from '@/components/offline/keep-offline'
import { ThemeSync } from '@/components/theme-sync'
import { routing } from '@/i18n/routing'
import '../globals.css'

const onest = Onest({ variable: '--font-onest', subsets: ['latin', 'cyrillic'] })

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: THEME_COLORS.dark },
  ],
  // The menu at the bottom then knows how much room an iPhone's home bar takes.
  viewportFit: 'cover',
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations('App'), getLocale()])
  return {
    title: { default: t('name'), template: `%s · ${t('name')}` },
    description: t('description'),
    // Named in full: the language prefix is left out only for pages.
    manifest: `/${locale}/manifest.webmanifest`,
    icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-180.png' },
    appleWebApp: { title: t('name') },
  }
}

export default async function LocaleLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <html
      lang={await getLocale()}
      className={`${onest.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={`${themeScript};${offerScript}`} />
      </head>
      <body className="min-h-full">
        <NextIntlClientProvider>
          <ThemeSync />
          {children}
          <Suspense>
            <KeepOffline />
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
