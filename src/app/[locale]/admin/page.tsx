import { getLocale, getTranslations } from 'next-intl/server'
import { DayBars } from '@/components/admin/day-bars'
import { formatFor } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { dashboardPeriods, getDashboard } from '@/lib/dashboard/queries'
import { addDays } from '@/lib/progress/days'
import { textParams } from '@/lib/search-params'

export const instant = false

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export default async function DashboardPage({ searchParams }: PageProps<'/[locale]/admin'>) {
  await requireRole(['editor', 'admin'])
  const query = textParams(await searchParams)
  const period = dashboardPeriods.find((days) => String(days) === query.days) ?? 30
  const [data, locale, t] = await Promise.all([getDashboard(period), getLocale() as Promise<Locale>, getTranslations('Dashboard')])
  const format = formatFor(locale)
  const days = Array.from({ length: period }, (_, index) => addDays(data.today, index - period + 1))
  const charts = [
    { key: 'active', values: data.active },
    { key: 'workouts', values: data.workouts },
    { key: 'newUsers', values: data.newUsers },
  ] as const

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <nav aria-label={t('period')} className="flex gap-1 rounded-xl bg-muted p-1">
          {dashboardPeriods.map((value) => (
            <Link
              key={value}
              href={{ pathname: '/admin', query: { days: value } }}
              aria-current={value === period ? 'page' : undefined}
              className="flex min-h-10 items-center rounded-lg px-3 text-muted-foreground hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {t('days', { count: value })}
            </Link>
          ))}
        </nav>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat name={t('people')} value={format.number(data.people)} note={t('peopleNote', { count: sum(data.newUsers), days: period })} />
        <Stat name={t('workoutsTotal')} value={format.number(sum(data.workouts))} note={t('inPeriod', { days: period })} />
        {data.retention.map(({ days: length, joined, kept }) => (
          <Stat
            key={length}
            name={t('retention', { days: length })}
            value={joined === 0 ? t('noFigure') : format.number(kept / joined, { style: 'percent', maximumFractionDigits: 0 })}
            note={t('retentionNote', { joined, kept, days: length })}
          />
        ))}
      </dl>

      <div className="flex flex-col gap-4">
        {charts.map(({ key, values }) => (
          // A new chart for another period, so the day pointed at does not stay behind.
          <DayBars key={`${key}-${period}`} name={t(key)} note={t(`${key}Note`)} days={days} values={values} />
        ))}
      </div>

      <section className="flex max-w-3xl flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('top')}</h2>
        <p className="text-sm text-muted-foreground">{t('inPeriod', { days: period })}</p>
        {data.top.length === 0 ? (
          <p>{t('noWorkouts')}</p>
        ) : (
          <table className="w-full text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('workout')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('times')}</th>
                <th className="py-2 text-right font-medium">{t('byPeople')}</th>
              </tr>
            </thead>
            <tbody>
              {data.top.map((row, index) => {
                const title = row.titles?.[locale] ?? row.titles?.en ?? row.title
                return (
                  <tr key={index} className="border-b">
                    <td className="py-3 pr-4 font-medium">
                      {row.workoutId ? (
                        <Link href={`/admin/workouts/${row.workoutId}`} prefetch={false} className="hover:underline">
                          {title}
                        </Link>
                      ) : (
                        title
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">{format.number(row.count)}</td>
                    <td className="py-3 text-right tabular-nums">{format.number(row.people)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-primary underline underline-offset-4">{t('showTable')}</summary>
        <div className="overflow-x-auto">
          <table data-testid="days-table" className="w-full max-w-3xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('day')}</th>
                {charts.map(({ key }) => (
                  <th key={key} className="py-2 pr-4 text-right font-medium">
                    {t(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day, index) => (
                <tr key={day} className="border-b">
                  <td className="py-2 pr-4 whitespace-nowrap">{format.day(day, 'long')}</td>
                  {charts.map(({ key, values }) => (
                    <td key={key} className="py-2 pr-4 text-right tabular-nums">
                      {format.number(values[index])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

function Stat({ name, value, note }: { name: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="text-3xl font-bold">{value}</dd>
      <dd className="text-sm text-muted-foreground">{note}</dd>
    </div>
  )
}
