import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Credits.title')

const linkStyle = 'inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4'

export default function CreditsPage() {
  const t = useTranslations('Credits')

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <section className="flex flex-col gap-1">
        <h2 className="font-semibold">{t('art')}</h2>
        {/* RepDB's licence fixes this wording, so it is the same in every language. */}
        <a href="https://repdb.co" lang="en" className={linkStyle}>
          Exercise data by RepDB (repdb.co)
        </a>
      </section>
      <section className="flex flex-col gap-1">
        <h2 className="font-semibold">{t('data')}</h2>
        <a href="https://github.com/yuhonas/free-exercise-db" lang="en" className={linkStyle}>
          free-exercise-db
        </a>
      </section>
      <section className="flex flex-col gap-1">
        <h2 className="font-semibold">{t('muscleMap')}</h2>
        <a href="https://github.com/vulovix/body-muscles" lang="en" className={linkStyle}>
          Body Muscles by Ivan Vulović (Apache-2.0)
        </a>
      </section>
      <Link href="/" className={linkStyle}>
        {t('home')}
      </Link>
    </main>
  )
}
