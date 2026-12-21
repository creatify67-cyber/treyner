import { useTranslations } from 'next-intl'
import type { AnnouncementState } from '@/lib/announcements/state'

const looks: Record<AnnouncementState, string> = {
  showing: 'bg-primary text-primary-foreground',
  scheduled: 'border border-primary text-primary',
  draft: 'bg-muted text-foreground',
  over: 'border text-muted-foreground',
}

export function AnnouncementStateBadge({ state }: { state: AnnouncementState }) {
  const t = useTranslations('AnnouncementState')
  return (
    <span data-testid="announcement-state" className={`inline-block rounded-md px-2 py-0.5 text-sm whitespace-nowrap ${looks[state]}`}>
      {t(state)}
    </span>
  )
}
