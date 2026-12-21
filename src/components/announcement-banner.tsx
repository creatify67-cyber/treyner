'use client'

import { X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'
import type { Locale } from '@/i18n/routing'
import type { Announcement } from '@/lib/announcements/types'
import { pickText } from '@/lib/content/filters'

const KEY = 'treyner:closed-announcements'
const CHANGED = 'treyner:closed-announcement'
/** Old ones are over long before this many. */
const KEPT = 50

/** The ids closed on this phone, as stored. Storage can be turned off; then a closed one comes back next time. */
function stored(): string {
  try {
    return localStorage.getItem(KEY) ?? '[]'
  } catch {
    return '[]'
  }
}
function closedIds(text: string): string[] {
  try {
    const ids: unknown = JSON.parse(text)
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

let closedNow: string[] = []
function close(id: string) {
  closedNow = [...closedNow, id]
  try {
    localStorage.setItem(KEY, JSON.stringify([...closedIds(stored()), id].slice(-KEPT)))
  } catch {}
  window.dispatchEvent(new Event(CHANGED))
}
function subscribe(changed: () => void) {
  window.addEventListener(CHANGED, changed)
  window.addEventListener('storage', changed)
  return () => {
    window.removeEventListener(CHANGED, changed)
    window.removeEventListener('storage', changed)
  }
}

/** The newest announcement this phone has not closed. */
export function AnnouncementBanner({ announcements }: { announcements: Announcement[] }) {
  const t = useTranslations('Announcements')
  const locale = useLocale() as Locale
  // Unknown on the server, so a closed one never flashes up first.
  const closed = useSyncExternalStore(subscribe, () => `${stored()}\n${closedNow.length}`, () => null)
  if (closed === null) return null
  const ids = [...closedIds(closed.split('\n')[0]), ...closedNow]
  const next = announcements.find((item) => !ids.includes(item.id))
  const text = next && pickText(next.texts, locale)
  if (!next || !text) return null

  return (
    <section aria-label={t('banner')} className="flex items-start gap-2 rounded-2xl border border-primary bg-card p-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{text.title}</p>
        {text.body && <p className="break-words whitespace-pre-line">{text.body}</p>}
      </div>
      <button
        type="button"
        aria-label={t('close', { title: text.title })}
        onClick={() => close(next.id)}
        className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <X aria-hidden className="size-5" />
      </button>
    </section>
  )
}
