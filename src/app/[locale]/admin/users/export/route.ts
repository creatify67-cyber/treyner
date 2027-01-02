import { hasLocale } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { routing } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { toTashkent } from '@/lib/tashkent'
import { toCsv } from '@/lib/users/csv'
import type { UserRow } from '@/lib/users/types'

/** Everybody as a spreadsheet file. The database writes each export to the audit log. */
export async function GET(_: Request, { params }: RouteContext<'/[locale]/admin/users/export'>) {
  const { locale } = await params
  const notThere = new Response(null, { status: 404 })
  if (!hasLocale(routing.locales, locale)) return notThere
  if ((await getCurrentUser())?.role !== 'admin') return notThere

  const [t, names, supabase] = await Promise.all([
    getTranslations({ locale, namespace: 'Users' }),
    getTranslations({ locale, namespace: 'Role' }),
    createServerSupabase(),
  ])
  const { data, error } = await supabase.rpc('export_users')
  if (error) return new Response(null, { status: 502 })
  const moment = (value: string | null) => (value ? toTashkent(value).replace('T', ' ') : '')
  const file = toCsv([
    [t('email'), t('name'), t('role'), t('state'), t('joined'), t('lastSignIn'), t('workouts'), t('lastWorkout')],
    ...(data as UserRow[]).map((row) => [
      row.email ?? '',
      row.display_name ?? '',
      names(row.role),
      row.disabled ? t('disabled') : t('active'),
      moment(row.joined),
      moment(row.last_sign_in),
      String(row.workouts),
      row.last_workout ?? '',
    ]),
  ])
  return new Response(file, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="treyner-users-${toTashkent(new Date().toISOString()).slice(0, 10)}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
