import { getLocale, getTranslations } from 'next-intl/server'
import { FilterSelect } from '@/components/admin/filter-select'
import { Pager } from '@/components/admin/pager'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { formatFor } from '@/i18n/format'
import { getPathname, Link } from '@/i18n/navigation'
import { labelOf } from '@/lib/auth/current-user'
import { requireRole } from '@/lib/auth/require-role'
import { oneOf, pageParam, textParams } from '@/lib/search-params'
import { tashkentDay } from '@/lib/tashkent'
import { listUsers, USERS_PAGE } from '@/lib/users/queries'
import { roles } from '@/lib/users/types'

export const instant = false

export default async function UsersPage({ searchParams }: PageProps<'/[locale]/admin/users'>) {
  await requireRole(['admin'])
  const query = textParams(await searchParams)
  const page = pageParam(query.page)
  const state = oneOf(['active', 'disabled'], query.state)
  const [{ rows, total }, locale, t, admin, names] = await Promise.all([
    listUsers({ search: query.q, role: oneOf(roles, query.role), disabled: state && state === 'disabled', page }),
    getLocale(),
    getTranslations('Users'),
    getTranslations('Admin'),
    getTranslations('Role'),
  ])
  const format = formatFor(locale)
  const any = { value: '', label: admin('any') }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <div className="flex flex-col items-end gap-1">
          {/* A file, so a plain link: nothing may fetch it ahead of a click. */}
          <a
            href={getPathname({ href: '/admin/users/export', locale })}
            download
            className="flex h-11 items-center rounded-lg border px-4 hover:bg-muted"
          >
            {t('export')}
          </a>
          <p className="text-sm text-muted-foreground">{t('exportNote')}</p>
        </div>
      </div>
      <form action={getPathname({ href: '/admin/users', locale })} className="flex flex-wrap items-end gap-3">
        <TextField label={t('search')} name="q" type="search" defaultValue={query.q} maxLength={200} />
        <FilterSelect name="role" label={t('role')} value={query.role} options={[any, ...roles.map((value) => ({ value, label: names(value) }))]} />
        <FilterSelect
          name="state"
          label={t('state')}
          value={state}
          options={[any, { value: 'active', label: t('active') }, { value: 'disabled', label: t('disabled') }]}
        />
        <Button type="submit" className="h-11 px-4 text-base">
          {admin('apply')}
        </Button>
        <Link href="/admin/users" className="flex h-11 items-center text-primary underline underline-offset-4">
          {admin('clear')}
        </Link>
      </form>
      <p data-testid="user-count" className="text-muted-foreground">
        {t('count', { count: total })}
      </p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-3xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('email')}</th>
                <th className="py-2 pr-4 font-medium">{t('role')}</th>
                <th className="py-2 pr-4 font-medium">{t('joined')}</th>
                <th className="py-2 pr-4 font-medium">{t('lastSignIn')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('workouts')}</th>
                <th className="py-2 pr-4 font-medium">{t('lastWorkout')}</th>
                <th className="py-2 font-medium">{t('state')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="py-3 pr-4">
                    <Link href={`/admin/users/${row.id}`} prefetch={false} className="font-medium hover:underline">
                      {labelOf({ id: row.id, email: row.email, name: row.display_name })}
                    </Link>
                    {row.email && row.display_name && <span className="block text-sm text-muted-foreground">{row.display_name}</span>}
                  </td>
                  <td className="py-3 pr-4">{names(row.role)}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">{format.day(tashkentDay(row.joined), 'long')}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">{row.last_sign_in ? format.day(tashkentDay(row.last_sign_in), 'long') : t('never')}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{format.number(row.workouts)}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">{row.last_workout ? format.day(row.last_workout, 'long') : t('never')}</td>
                  <td className="py-3">{row.disabled ? <strong className="text-destructive">{t('disabled')}</strong> : t('active')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager pathname="/admin/users" query={query} page={page} pages={Math.ceil(total / USERS_PAGE)} />
    </div>
  )
}
