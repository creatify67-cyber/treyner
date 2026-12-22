// The browser's offer to install the app comes early, often before React runs. The script below holds
// it, which also keeps the browser from showing its own bar, until somebody taps our button.

export type InstallEvent = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

declare global {
  interface Window {
    treynerInstall?: InstallEvent
  }
}

export const OFFER_CHANGED = 'treyner:install'

export const offerScript = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.treynerInstall=e;dispatchEvent(new Event('${OFFER_CHANGED}'))})`
