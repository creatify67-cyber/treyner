import { getTranslations } from 'next-intl/server'
import { addWay } from '@/lib/auth/actions'
import { labelOf, type CurrentUser } from '@/lib/auth/current-user'
import { ownWays, waysToAdd } from '@/lib/auth/ways'
import { getSettings } from '@/lib/settings/queries'
import { MethodButtons } from './method-buttons'
import { RemoveWay } from './remove-way'

const messages = { added: 'added', removed: 'removed', taken: 'taken', cancelled: 'cancelled', failed: 'failed' } as const

/** How somebody signs in: what they have, what they can add, and what they can take away. */
export async function WaysIn({ user, result }: { user: CurrentUser; result?: string }) {
  const [t, { flags }] = await Promise.all([getTranslations('SignIn'), getSettings()])
  const mine = ownWays(user.ways, flags)
  const more = waysToAdd(user.ways, flags)
  const message = result && Object.hasOwn(messages, result) ? messages[result as keyof typeof messages] : null
  if (mine.length === 0 && more.length === 0) return null

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t('ways')}</h2>
      {message && (
        <p
          role={message === 'added' || message === 'removed' ? 'status' : 'alert'}
          data-testid="ways-message"
          className={message === 'added' || message === 'removed' ? '' : 'text-destructive'}
        >
          {t(`result.${message}`)}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {mine.map(({ way, name, removable }) => (
          <li key={way} data-testid={`way-${way}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <span className="min-w-0">
              <span className="block font-medium">{t(`name.${way}`)}</span>
              {/* The account is named right above; only another name or email says something new. */}
              {name && name !== labelOf(user) && <span className="block truncate text-sm text-muted-foreground">{name}</span>}
            </span>
            {removable && way !== 'email' && <RemoveWay method={way} />}
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">{t('whyAdd')}</p>
          <MethodButtons methods={more} action={addWay} adding />
        </>
      )}
    </section>
  )
}
