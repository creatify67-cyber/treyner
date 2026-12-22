import { useTranslations } from 'next-intl'
import { SavedWorkouts } from '@/components/offline/saved-workouts'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Offline.title')

/** Kept by the service worker and shown in place of a page that cannot load. It knows nobody and asks for nothing. */
export default function OfflinePage() {
  const t = useTranslations('Offline')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <p className="font-bold text-primary">TREYNER</p>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('text')}</p>
      </div>
      <SavedWorkouts />
    </main>
  )
}
