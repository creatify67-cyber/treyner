import { useTranslations } from 'next-intl'

/** Shown while a list loads, at roughly the size of what replaces it. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  const t = useTranslations('Library')
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{t('loading')}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-[74px] animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
      ))}
    </div>
  )
}
