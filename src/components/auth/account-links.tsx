import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { getCurrentUser } from '@/lib/auth/current-user'
import { SignOutButton } from './sign-out-button'

const linkStyle = 'text-primary underline underline-offset-4'

export async function AccountLinks() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations('Account')])

  if (!user) {
    return (
      <div className="flex min-h-11 items-center gap-6">
        <Link href="/sign-in" className={linkStyle}>
          {t('signIn')}
        </Link>
        <Link href="/sign-up" className={linkStyle}>
          {t('signUp')}
        </Link>
      </div>
    )
  }
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-3">
      <span className="min-w-0 truncate text-muted-foreground">{user.email}</span>
      {user.role !== 'user' && (
        <Link href="/admin" className={linkStyle}>
          {t('admin')}
        </Link>
      )}
      <SignOutButton />
    </div>
  )
}
