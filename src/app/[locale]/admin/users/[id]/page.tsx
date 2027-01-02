import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { equipmentName } from '@/components/admin/equipment'
import { UserAccount } from '@/components/admin/user-account'
import { minutesOf } from '@/components/workout-card'
import { formatFor } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import { labelOf } from '@/lib/auth/current-user'
import { wayOf } from '@/lib/auth/methods'
import { requireRole } from '@/lib/auth/require-role'
import { oneOf } from '@/lib/search-params'
import { tashkentDay } from '@/lib/tashkent'
import { getUserDetails } from '@/lib/users/queries'
import { bodyAreas, goals } from '@/lib/workouts/types'

export const instant = false

const levels = ['beginner', 'intermediate', 'advanced'] as const

export default async function UserPage({ params }: PageProps<'/[locale]/admin/users/[id]'>) {
  const me = await requireRole(['admin'])
  const user = await getUserDetails((await params).id)
  if (!user) notFound()
  const [locale, t, signIn, profile, roleNames, languages, goalNames, levelNames, areas, equipment, library] = await Promise.all([
    getLocale(),
    getTranslations('Users'),
    getTranslations('SignIn'),
    getTranslations('Profile'),
    getTranslations('Role'),
    getTranslations('LanguageName'),
    getTranslations('Goal'),
    getTranslations('Level'),
    getTranslations('BodyArea'),
    getTranslations('Equipment'),
    getTranslations('Library'),
  ])
  const format = formatFor(locale)
  const goal = oneOf(goals, user.goal ?? undefined)
  const level = oneOf(levels, user.level ?? undefined)
  const focus = user.focusAreas.flatMap((area) => oneOf(bodyAreas, area) ?? [])

  return (
    <div className="flex flex-col gap-8">
      <Link href="/admin/users" className="self-start text-primary underline underline-offset-4">
        {t('title')}
      </Link>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-3xl font-bold break-words">{labelOf({ id: user.id, email: user.email, name: user.displayName })}</h1>
        <span data-testid="user-state" className={user.disabled ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
          {user.disabled ? t('disabled') : t('active')}
        </span>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t('profile')}</h2>
          <dl className="grid grid-cols-2 gap-4">
            {user.displayName && <Fact name={t('name')}>{user.displayName}</Fact>}
            <Fact name={t('role')}>{roleNames(user.role)}</Fact>
            <Fact name={t('joined')}>{format.day(tashkentDay(user.joined), 'long')}</Fact>
            <Fact name={t('lastSignIn')}>{user.lastSignIn ? format.day(tashkentDay(user.lastSignIn), 'long') : t('never')}</Fact>
            <Fact name={t('ways')}>{format.list(user.ways.map((provider) => signIn(`name.${wayOf(provider) ?? 'other'}`)))}</Fact>
            <Fact name={t('language')}>{languages(user.language)}</Fact>
            {goal && <Fact name={profile('goal')}>{goalNames(goal)}</Fact>}
            {level && <Fact name={profile('level')}>{levelNames(level)}</Fact>}
            {user.daysPerWeek && <Fact name={profile('daysAWeek')}>{format.number(user.daysPerWeek)}</Fact>}
            {goal && <Fact name={profile('focus')}>{focus.length > 0 ? format.list(focus.map((area) => areas(area))) : profile('wholeBody')}</Fact>}
            {goal && (
              <Fact name={profile('equipment')}>
                {user.equipment.length > 0 ? format.list(user.equipment.map((item) => equipmentName(equipment, item))) : profile('none')}
              </Fact>
            )}
          </dl>
          {!goal && <p className="text-muted-foreground">{t('noAnswers')}</p>}
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t('account')}</h2>
          {/* A new form once the role is really changed, so it starts from what is stored. */}
          {user.id === me.id ? <p>{t('own')}</p> : <UserAccount key={user.id} id={user.id} role={user.role} disabled={user.disabled} />}
        </section>
      </div>

      <section className="flex max-w-3xl flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('history')}</h2>
        <p className="text-sm text-muted-foreground">{t('private')}</p>
        {user.history.length === 0 ? (
          <p>{t('noWorkouts')}</p>
        ) : (
          <ul className="flex flex-col">
            {user.history.map((log, index) => (
              <li key={index} data-testid="user-workout" className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b py-3">
                <span className="font-medium">{log.title}</span>
                <span className="text-muted-foreground">
                  {format.day(log.localDate, 'long')} · {library('minutes', { minutes: minutesOf(log.durationSeconds) })}
                </span>
              </li>
            ))}
          </ul>
        )}
        {user.workouts > user.history.length && <p className="text-muted-foreground">{t('newest', { shown: user.history.length, total: user.workouts })}</p>}
      </section>
    </div>
  )
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  )
}
