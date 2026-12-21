import { getLocale, getTranslations } from 'next-intl/server'
import { FilterSelect } from '@/components/admin/filter-select'
import { Pager } from '@/components/admin/pager'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { formatFor } from '@/i18n/format'
import { getPathname, Link } from '@/i18n/navigation'
import { changes, linkOf, nameOf, type Change } from '@/lib/audit/changes'
import { AUDIT_PAGE, auditActions, auditTables, listAudit } from '@/lib/audit/queries'
import { requireRole } from '@/lib/auth/require-role'
import { oneOf, pageParam, textParams } from '@/lib/search-params'
import { tashkentDay, tashkentTime } from '@/lib/tashkent'

export const instant = false

export default async function AuditPage({ searchParams }: PageProps<'/[locale]/admin/audit'>) {
  await requireRole(['admin'])
  const query = textParams(await searchParams)
  const page = pageParam(query.page)
  const table = oneOf(auditTables, query.table)
  const action = oneOf(auditActions, query.action)
  const [{ entries, total }, locale, t, admin, tables, actions] = await Promise.all([
    listAudit({ table, action, who: query.who, page }),
    getLocale(),
    getTranslations('Audit'),
    getTranslations('Admin'),
    getTranslations('AuditTable'),
    getTranslations('AuditAction'),
  ])
  const format = formatFor(locale)
  const any = { value: '', label: admin('any') }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <form action={getPathname({ href: '/admin/audit', locale })} className="flex flex-wrap items-end gap-3">
        <TextField label={t('who')} name="who" type="search" defaultValue={query.who} maxLength={200} />
        <FilterSelect name="table" label={t('table')} value={table} options={[any, ...auditTables.map((value) => ({ value, label: tables(value) }))]} />
        <FilterSelect name="action" label={t('action')} value={action} options={[any, ...auditActions.map((value) => ({ value, label: actions(value) }))]} />
        <Button type="submit" className="h-11 px-4 text-base">
          {admin('apply')}
        </Button>
        <Link href="/admin/audit" className="flex h-11 items-center text-primary underline underline-offset-4">
          {admin('clear')}
        </Link>
      </form>
      <p data-testid="audit-count" className="text-muted-foreground">
        {t('count', { count: total })}
      </p>
      <ul className="flex flex-col">
        {entries.map((entry) => {
          const list = changes(entry.before, entry.after)
          const link = linkOf(entry.table_name, entry.row_id)
          const name = nameOf(entry) ?? entry.row_id
          return (
            <li key={entry.id} data-testid="audit-entry" className="grid gap-x-6 gap-y-2 border-b py-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
              <div className="text-sm text-muted-foreground">
                <p>
                  {format.day(tashkentDay(entry.created_at), 'long')}, {tashkentTime(entry.created_at)}
                </p>
                <p className="break-words text-foreground">{entry.actor_email ?? (entry.actor ? t('deletedAccount') : t('script'))}</p>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <p>
                  <strong>{actions(entry.action)}</strong> · {tables(entry.table_name)} ·{' '}
                  {link && entry.action !== 'delete' ? (
                    <Link href={link} prefetch={false} className="break-all text-primary underline underline-offset-4">
                      {name}
                    </Link>
                  ) : (
                    <span className="break-all">{name}</span>
                  )}
                </p>
                {entry.action === 'update' ? (
                  <Changes list={list} was={t('was')} now={t('now')} />
                ) : (
                  list.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-sm text-muted-foreground">{t('details')}</summary>
                      <Changes list={list} was={t('was')} now={t('now')} />
                    </details>
                  )
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <Pager pathname="/admin/audit" query={query} page={page} pages={Math.ceil(total / AUDIT_PAGE)} />
    </div>
  )
}

/** Column names are the database's own, so they match what a developer looks for. */
function Changes({ list, was, now }: { list: Change[]; was: string; now: string }) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {list.map(({ field, before, after }) => (
        <div key={field} data-testid="audit-change" className="grid gap-x-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt className="font-mono break-words text-muted-foreground">{field}</dt>
          <dd className="max-h-40 overflow-y-auto break-words whitespace-pre-wrap">
            {before && (
              <span className="text-muted-foreground line-through">
                <span className="sr-only">{was} </span>
                {before}
              </span>
            )}
            {before && after && ' → '}
            {after && (
              <span>
                <span className="sr-only">{now} </span>
                {after}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
