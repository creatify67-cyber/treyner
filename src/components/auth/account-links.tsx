import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { getCurrentUser, isStaffAccount, labelOf } from '@/lib/auth/current-user'
import { getSettings } from '@/lib/settings/queries'
import { supabaseConfig } from '@/lib/supabase/config'
import { SignOutButton } from './sign-out-button'

const linkStyle = 'inline-flex min-h-11 min-w-11 items-center text-primary underline underline-offset-4'

export async function AccountLinks() {
  // Signing in cannot work before the keys are set.
  if (!supabaseConfig()) return null
  const [user, t, { flags }] = await Promise.all([getCurrentUser(), getTranslations('Account'), getSettings()])

  if (!user) {
    return (
      <div className="flex min-h-11 items-center gap-6">
        <Link href="/sign-in" className={linkStyle}>
          {t('signIn')}
        </Link>
        {flags.emailSignUp && (
          <Link href="/sign-up" className={linkStyle}>
            {t('signUp')}
          </Link>
        )}
      </div>
    )
  }
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-3">
      <span className="min-w-0 truncate text-muted-foreground">{labelOf(user)}</span>
      {isStaffAccount(user) && (
        <Link href="/admin" className={linkStyle}>
          {t('admin')}
        </Link>
      )}
      <SignOutButton />
    </div>
  )
}
