import { defineRouting } from 'next-intl/routing'

export const LANGUAGE_COOKIE = 'NEXT_LOCALE'

export const routing = defineRouting({
  locales: ['uz', 'ru', 'en'],
  defaultLocale: 'uz',
  localePrefix: 'as-needed',
  // Remembered for a year. Otherwise an app on the home screen forgets it each time it is closed.
  localeCookie: { name: LANGUAGE_COOKIE, maxAge: 365 * 24 * 60 * 60 },
})

/** Where the app on the home screen starts: its language counts until somebody has chosen another. */
export const START_LANGUAGE = 'app'

export type Locale = (typeof routing.locales)[number]
