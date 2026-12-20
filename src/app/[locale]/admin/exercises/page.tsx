import { getLocale, getTranslations } from 'next-intl/server'
import { commonEquipment, equipmentName } from '@/components/admin/equipment'
import { FilterSelect } from '@/components/admin/filter-select'
import { Pager } from '@/components/admin/pager'
import { StatusBadge, TextStateBadge } from '@/components/admin/status-badge'
import { Thumbnail } from '@/components/admin/thumbnail'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { getPathname, Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { listExercises, PAGE_SIZE } from '@/lib/exercises/queries'
import { muscles } from '@/lib/import/types'
import { oneOf, pageParam, textParams } from '@/lib/search-params'

export const instant = false

export default async function ExercisesPage({ searchParams }: PageProps<'/[locale]/admin/exercises'>) {
  await requireRole(['editor', 'admin'])
  const query = textParams(await searchParams)
  const page = pageParam(query.page)
  const [{ rows, total }, locale, t, muscleNames, equipmentNames, levels] = await Promise.all([
    listExercises({
      q: query.q,
      status: oneOf(['draft', 'published'], query.status),
      equipment: oneOf(['none', ...commonEquipment], query.equipment),
      muscle: oneOf(muscles, query.muscle),
      launchOnly: query.launch === '1',
      page,
    }),
    getLocale(),
    getTranslations('Admin'),
    getTranslations('Muscle'),
    getTranslations('Equipment'),
    getTranslations('Level'),
  ])
  const any = { value: '', label: t('any') }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('exercises')}</h1>
      <form action={getPathname({ href: '/admin/exercises', locale })} className="flex flex-wrap items-end gap-3">
        <TextField label={t('search')} name="q" type="search" defaultValue={query.q} />
        <FilterSelect
          name="status"
          label={t('status')}
          value={query.status}
          options={[any, { value: 'draft', label: t('draft') }, { value: 'published', label: t('published') }]}
        />
        <FilterSelect
          name="equipment"
          label={t('equipment')}
          value={query.equipment}
          options={[
            any,
            { value: 'none', label: t('noEquipment') },
            ...commonEquipment.map((value) => ({ value, label: equipmentName(equipmentNames, value) })),
          ]}
        />
        <FilterSelect
          name="muscle"
          label={t('muscle')}
          value={query.muscle}
          options={[any, ...muscles.map((value) => ({ value, label: muscleNames(value) }))]}
        />
        <label className="flex h-11 items-center gap-2">
          <input type="checkbox" name="launch" value="1" defaultChecked={query.launch === '1'} className="size-5" />
          {t('launchOnly')}
        </label>
        <Button type="submit" className="h-11 px-4 text-base">
          {t('apply')}
        </Button>
        <Link href="/admin/exercises" className="flex h-11 items-center text-primary underline underline-offset-4">
          {t('clear')}
        </Link>
      </form>

      <p data-testid="exercise-count" data-count={total} className="text-muted-foreground">
        {t('count', { count: total })}
      </p>

      {rows.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-3xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('name')}</th>
                <th className="py-2 pr-4 font-medium">{t('level')}</th>
                <th className="py-2 pr-4 font-medium">{t('equipment')}</th>
                <th className="py-2 pr-4 font-medium">{t('text')}</th>
                <th className="py-2 font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="py-2 pr-4">
                    <Link
                      href={`/admin/exercises/${row.id}`}
                      // 50 rows would each load a whole editor in the background.
                      prefetch={false}
                      className="flex items-center gap-3 hover:underline">
                      <Thumbnail source={row.art_source} frames={row.art_frames} />
                      <span>
                        <span className="block font-medium">{row[`name_${locale}`] ?? row.name_en ?? row.slug}</span>
                        {locale !== 'en' && row[`name_${locale}`] && (
                          <span lang="en" className="block text-sm text-muted-foreground">
                            {row.name_en}
                          </span>
                        )}
                      </span>
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{row.level && levels(row.level)}</td>
                  <td className="py-2 pr-4">
                    {row.equipment.length === 0
                      ? t('noEquipment')
                      : row.equipment.map((item) => equipmentName(equipmentNames, item)).join(', ')}
                  </td>
                  <td className="py-2 pr-4">
                    <span className="flex flex-wrap gap-1">
                      {routing.locales.map((language) => (
                        <TextStateBadge key={language} language={language} state={row[`state_${language}`]} />
                      ))}
                    </span>
                  </td>
                  <td className="py-2">
                    <StatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager pathname="/admin/exercises" query={query} page={page} pages={Math.ceil(total / PAGE_SIZE)} />
    </div>
  )
}
