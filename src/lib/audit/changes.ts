type Row = Record<string, unknown> | null
export type Change = { field: string; before: string; after: string }

/** The same value gives the same text, whatever the order of its keys. */
const text = (value: unknown): string =>
  value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : JSON.stringify(value, (_, item) =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
            : item,
        )

const always = ['created_at', 'updated_at']

/** What an entry of the audit log changed. Something added or removed lists what it held. */
export function changes(before: Row, after: Row): Change[] {
  return Object.keys({ ...before, ...after })
    .filter((field) => !always.includes(field))
    .map((field) => ({ field, before: text(before?.[field]), after: text(after?.[field]) }))
    .filter((change) => change.before !== change.after)
}

/** What people call the row, when it says so itself. */
export function nameOf({ before, after }: { before: Row; after: Row }): string | null {
  const row = after ?? before
  const name = row?.name ?? row?.title ?? row?.slug
  return typeof name === 'string' ? name : null
}

const pages: Record<string, string> = {
  exercises: 'exercises',
  exercise_translations: 'exercises',
  workouts: 'workouts',
  workout_translations: 'workouts',
  plans: 'plans',
  plan_translations: 'plans',
  plan_days: 'plans',
  lessons: 'lessons',
  lesson_translations: 'lessons',
  announcements: 'announcements',
  announcement_translations: 'announcements',
  user_roles: 'users',
  account_flags: 'users',
}

/** The admin page where the row is edited, if it has one. */
export function linkOf(table: string, rowId: string): string | null {
  if (table === 'app_settings') return '/admin/settings'
  return pages[table] ? `/admin/${pages[table]}/${rowId.split(':')[0]}` : null
}
