/** How somebody can put the app on their home screen. */
export type InstallWay = 'installed' | 'button' | 'iphone' | 'in-app' | 'menu'

type Device = {
  /** Opened from the home screen. */
  standalone: boolean
  /** The browser has offered to install it. */
  canAsk: boolean
  userAgent: string
  touchPoints: number
}

export function installWay({ standalone, canAsk, userAgent, touchPoints }: Device): InstallWay {
  if (standalone) return 'installed'
  if (canAsk) return 'button'
  const apple = /iPhone|iPod|iPad/.test(userAgent) || (userAgent.includes('Macintosh') && touchPoints > 1)
  // Browsers inside other apps, such as Instagram, cannot add anything to the home screen.
  if (apple ? !userAgent.includes('Safari/') : userAgent.includes('; wv)')) return 'in-app'
  return apple ? 'iphone' : 'menu'
}
