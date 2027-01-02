/**
 * Browsers inside other apps, such as the ones that open links in Telegram and Instagram. Google refuses
 * to sign people in there, so the page offers the phone's own browser.
 */
export type Phone = 'ios' | 'android' | 'other'
export type Surroundings = { userAgent: string; standalone: boolean; telegram: boolean }

const NAMED = /Instagram|FBAN|FBAV|FB_IAB|Telegram|TikTok|musical_ly|BytedanceWebview|Line\/|VKAndroidApp|VKClient|Snapchat/i

export function inAppBrowser({ userAgent, standalone, telegram }: Surroundings): Phone | null {
  // The app on the home screen looks like one of them on an iPhone, but Google lets it in.
  if (standalone) return null
  const ios = /iPhone|iPad|iPod/.test(userAgent)
  const android = /Android/.test(userAgent)
  const phone = ios ? 'ios' : android ? 'android' : 'other'
  if (telegram || NAMED.test(userAgent)) return phone
  // Android says "wv" in every such browser; on an iPhone they leave out "Safari".
  if ((android && /; wv\)/.test(userAgent)) || (ios && !/Safari\//.test(userAgent))) return phone
  return null
}

/** An address that the phone opens in its own browser, or null where there is no such thing. */
export function outsideAddress(address: string, phone: Phone): string | null {
  const { protocol, host, pathname, search } = new URL(address)
  if (protocol !== 'https:') return null
  if (phone === 'ios') return `x-safari-https://${host}${pathname}${search}`
  if (phone === 'android') return `intent://${host}${pathname}${search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
  return null
}
