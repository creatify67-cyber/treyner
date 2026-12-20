import { getLocale, getTranslations } from 'next-intl/server'
import { FilterSelect } from '@/components/admin/filter-select'
import { Pager } from '@/components/admin/pager'
import { TextStateBadge } from '@/components/admin/status-badge'
import { Thumbnail } from '@/components/admin/thumbnail'
import { Button } from '@/components/ui/button'
import { getPathname, Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { launchProgress, listExercises, PAGE_SIZE } from '@/lib/exercises/queries'
import { translationStates } from '@/lib/exercises/translation-status'
import { oneOf, pageParam, textParams } from '@/lib/search-params'

export const instant = false

const unfinished = translationStates.filter((state) => state !== 'reviewed')

export default async function TranslationsPage({ searchParams }: PageProps<'/[locale]/admin/translations'>) {
  await requireRole(['editor', 'admin'])
  const query = textParams(await searchParams)
  const page = pageParam(query.page)
  const language = oneOf(routing.locales, query.language) ?? 'uz'
  const state = oneOf(translationStates, query.state)
  const everyExercise = query.set === 'all'

  const [{ rows, total }, progress, locale, t, states, languages] = await Promise.all([
    listExercises({
      launchOnly: !everyExercise,
      text: { language, states: state ? [state] : unfinished },
      page,
    }),
    Promise.all(routing.locales.map(async (item) => ({ language: item, ...(await launchProgress(item)) }))),
    getLocale(),
    getTranslations('Admin'),
    getTranslations('TextState'),
    getTranslations('LanguageName'),
  ])

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('translations')}</h1>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {progress.map((item) => (
          <div key={item.language} data-testid={`progress-${item.language}`}>
            <dt className="text-sm text-muted-foreground">{languages(item.language)}</dt>
            <dd className="font-medium">{t('progress', { reviewed: item.reviewed, total: item.total })}</dd>
          </div>
        ))}
      </dl>
      <form action={getPathname({ href: '/admin/translations', locale })} className="flex flex-wrap items-end gap-3">
        <FilterSelect
          name="language"
          label={t('language')}
          value={language}
          options={routing.locales.map((value) => ({ value, label: languages(value) }))}
        />
        <FilterSelect
          name="state"
          label={t('state')}
          value={state}
          options={[
            { value: '', label: t('toDo') },
            ...translationStates.map((value) => ({ value, label: states(value) })),
          ]}
        />
        <FilterSelect
          name="set"
          label={t('exercises')}
          value={everyExercise ? 'all' : ''}
          options={[
            { value: '', label: t('launchOnly') },
            { value: 'all', label: t('any') },
          ]}
        />
        <Button type="submit" className="h-11 px-4 text-base">
          {t('apply')}
        </Button>
      </form>
      <p data-testid="exercise-count" data-count={total} className="text-muted-foreground">
        {t('count', { count: total })}
      </p>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <li key={row.id} className="border-b">
            <Link
              href={{ pathname: `/admin/exercises/${row.id}`, query: { tab: language } }}
              prefetch={false}
              className="flex items-center gap-3 py-2 hover:bg-muted"
            >
              <Thumbnail source={row.art_source} frames={row.art_frames} />
              <span className="min-w-0 flex-1 font-medium">{row.name_en ?? row.slug}</span>
              <TextStateBadge state={row[`state_${language}`]} />
            </Link>
          </li>
        ))}
      </ul>
      <Pager pathname="/admin/translations" query={query} page={page} pages={Math.ceil(total / PAGE_SIZE)} />
    </div>
  )
}
