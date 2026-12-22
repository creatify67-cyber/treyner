import { useTranslations } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { commonEquipment, equipmentName } from '@/components/admin/equipment'
import { FilterSelect } from '@/components/admin/filter-select'
import { LibraryTabs } from '@/components/library-tabs'
import { ListSkeleton } from '@/components/list-skeleton'
import { Button } from '@/components/ui/button'
import { WorkoutCard } from '@/components/workout-card'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { durationBands, filterWorkouts, libraryFilters } from '@/lib/content/filters'
import { listPublicWorkouts } from '@/lib/content/queries'
import { textParams } from '@/lib/search-params'
import { bodyAreas, goals } from '@/lib/workouts/types'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Library.workouts')

export default function WorkoutsPage({ searchParams }: PageProps<'/[locale]/workouts'>) {
  const t = useTranslations('Library')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <LibraryTabs current="workouts" />
      <h1 className="text-3xl font-bold">{t('workouts')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Library searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

async function Library({ searchParams }: Pick<PageProps<'/[locale]/workouts'>, 'searchParams'>) {
  const [params, locale, t, levels, goalNames, areaNames, equipmentNames, all] = await Promise.all([
    searchParams,
    getLocale() as Promise<Locale>,
    getTranslations('Library'),
    getTranslations('Level'),
    getTranslations('Goal'),
    getTranslations('BodyArea'),
    getTranslations('Equipment'),
    listPublicWorkouts(),
  ])
  const filters = libraryFilters(textParams(params))
  const shown = filterWorkouts(all, filters)
  const any = { value: '', label: t('any') }

  return (
    <>
      <form role="search" className="grid grid-cols-2 gap-3">
        <label className="col-span-2 flex flex-col gap-1 text-sm text-muted-foreground">
          {t('search')}
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={100}
            className="h-11 rounded-lg border border-input bg-card px-3 text-base text-foreground"
          />
        </label>
        <FilterSelect
          name="area"
          label={t('area')}
          value={filters.area}
          options={[any, ...bodyAreas.map((value) => ({ value, label: areaNames(value) }))]}
        />
        <FilterSelect
          name="level"
          label={t('level')}
          value={filters.level}
          options={[any, ...(['beginner', 'intermediate', 'advanced'] as const).map((value) => ({ value, label: levels(value) }))]}
        />
        <FilterSelect
          name="length"
          label={t('length')}
          value={filters.length}
          options={[any, ...durationBands.map((value) => ({ value, label: t(value) }))]}
        />
        <FilterSelect
          name="goal"
          label={t('goal')}
          value={filters.goal}
          options={[any, ...goals.map((value) => ({ value, label: goalNames(value) }))]}
        />
        <div className="col-span-2">
          <FilterSelect
            name="equipment"
            label={t('equipment')}
            value={filters.equipment}
            options={[
              any,
              { value: 'none', label: t('noEquipment') },
              ...commonEquipment.map((value) => ({ value, label: equipmentName(equipmentNames, value) })),
            ]}
          />
        </div>
        <Button type="submit" className="h-11 text-base">
          {t('show')}
        </Button>
        <Link href="/workouts" className="flex h-11 items-center justify-center text-primary underline underline-offset-4">
          {t('clear')}
        </Link>
      </form>

      <p role="status" className="text-muted-foreground">
        {t('workoutCount', { count: shown.length })}
      </p>
      {all.length === 0 ? (
        <p>{t('noWorkouts')}</p>
      ) : shown.length === 0 ? (
        <p>{t('noMatch')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((workout) => (
            <li key={workout.id}>
              <WorkoutCard workout={workout} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
