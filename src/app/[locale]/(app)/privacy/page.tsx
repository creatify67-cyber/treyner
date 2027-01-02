import { useTranslations } from 'next-intl'
import { useFormat } from '@/i18n/format'
import { titled } from '@/i18n/title'
import { approved, operator, PRIVACY_VERSION } from '@/lib/privacy/policy'

export const generateMetadata = titled('Privacy.title')

const sections = ['who', 'what', 'why', 'where', 'staff', 'apps', 'howLong', 'rights', 'phone', 'age', 'changes'] as const

export default function PrivacyPage() {
  const t = useTranslations('Privacy')
  const format = useFormat()
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      {!approved && (
        <p role="note" className="rounded-xl border border-destructive p-3 font-semibold text-destructive">
          {t('draft')}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('version', { day: format.day(PRIVACY_VERSION, 'long') })}</p>
      </div>
      {sections.map((name) => (
        <section key={name} className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t(`${name}Title`)}</h2>
          <p className="whitespace-pre-line">{t.rich(`${name}Text`, {
              name: operator.name,
              email: () => (
                <a href={`mailto:${operator.email}`} className="text-primary underline underline-offset-4">
                  {operator.email}
                </a>
              ),
            })}</p>
        </section>
      ))}
    </main>
  )
}
