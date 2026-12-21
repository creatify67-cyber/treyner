import type { MetadataRoute } from 'next'
import { hasLocale } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { routing, START_LANGUAGE } from '@/i18n/routing'
import { THEME_COLORS } from '@/components/theme'

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }))

/** What a phone needs to install the app, in the language it is read in. */
export async function GET(_: Request, { params }: RouteContext<'/[locale]/manifest.webmanifest'>) {
  const { locale } = await params
  if (!hasLocale(routing.locales, locale)) return new Response(null, { status: 404 })
  const t = await getTranslations({ locale, namespace: 'App' })
  const manifest: MetadataRoute.Manifest = {
    // The same in every language, so changing it does not make a second app.
    id: '/',
    name: t('name'),
    short_name: t('name'),
    description: t('description'),
    lang: locale,
    // On an iPhone the app has cookies of its own, so the address has to say the language, Uzbek too.
    start_url: `/?${START_LANGUAGE}=${locale}`,
    scope: '/',
    display: 'standalone',
    background_color: THEME_COLORS.light,
    theme_color: THEME_COLORS.light,
    categories: ['fitness', 'health'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
  return Response.json(manifest, { headers: { 'content-type': 'application/manifest+json' } })
}
