import { useSyncExternalStore } from 'react'
import { OFFER_CHANGED } from './offer'
import { installWay, type InstallWay } from './rules'

const CLOSED = 'treyner:install-closed'
let installedNow = false
let closedNow = false

function subscribe(changed: () => void) {
  const installed = () => {
    installedNow = true
    changed()
  }
  window.addEventListener(OFFER_CHANGED, changed)
  window.addEventListener('appinstalled', installed)
  return () => {
    window.removeEventListener(OFFER_CHANGED, changed)
    window.removeEventListener('appinstalled', installed)
  }
}

const wayNow = (): InstallWay =>
  installWay({
    // iPhones say it in a property of their own.
    standalone: installedNow || window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true),
    canAsk: window.treynerInstall !== undefined,
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
  })

function closedBefore() {
  try {
    return closedNow || localStorage.getItem(CLOSED) !== null
  } catch {
    return closedNow
  }
}

/** Null on the server, where nobody knows yet. */
export const useInstallWay = () => useSyncExternalStore(subscribe, wayNow, () => null)

/** Whether the card on Home was closed on this phone. True until known, so it never flashes up. */
export const useInstallClosed = () => useSyncExternalStore(subscribe, closedBefore, () => true)

export function closeInstall() {
  closedNow = true
  try {
    localStorage.setItem(CLOSED, '1')
  } catch {}
  window.dispatchEvent(new Event(OFFER_CHANGED))
}

/** The browser's own question. It can be asked once; a no counts as closing the card. */
export async function askToInstall() {
  const offer = window.treynerInstall
  if (!offer) return
  await offer.prompt()
  const { outcome } = await offer.userChoice
  window.treynerInstall = undefined
  if (outcome === 'dismissed') closeInstall()
  else window.dispatchEvent(new Event(OFFER_CHANGED))
}
