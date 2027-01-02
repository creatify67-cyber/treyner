import { getTranslations } from 'next-intl/server'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { AdminLink } from '@/components/admin/admin-link'
import { AiReadyProvider } from '@/components/admin/ai-ready'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Link } from '@/i18n/navigation'
import { labelOf } from '@/lib/auth/current-user'
import { requireRole } from '@/lib/auth/require-role'

// Nothing here may appear before we know who is asking, so the page waits for that check.
export const instant = false

export default async function AdminLayout({ children }: LayoutProps<'/[locale]/admin'>) {
  const user = await requireRole(['editor', 'admin'])
  const [t, security] = await Promise.all([getTranslations('Admin'), getTranslations('Security')])

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b p-4 md:sticky md:top-0 md:h-dvh md:w-60 md:overflow-y-auto md:border-r md:border-b-0">
        <p className="text-lg font-bold text-primary">TREYNER</p>
        <nav aria-label={t('menu')} data-testid="admin-menu" className="flex flex-col gap-1">
          <AdminLink href="/admin" exact>
            {t('dashboard')}
          </AdminLink>
          <AdminLink href="/admin/exercises">{t('exercises')}</AdminLink>
          <AdminLink href="/admin/workouts">{t('workouts')}</AdminLink>
          <AdminLink href="/admin/plans">{t('plans')}</AdminLink>
          <AdminLink href="/admin/lessons">{t('lessons')}</AdminLink>
          <AdminLink href="/admin/announcements">{t('announcements')}</AdminLink>
          <AdminLink href="/admin/translations">{t('translations')}</AdminLink>
          {user.role === 'admin' && (
            <>
              <AdminLink href="/admin/users">{t('users')}</AdminLink>
              <AdminLink href="/admin/settings">{t('settings')}</AdminLink>
              <AdminLink href="/admin/audit">{t('audit')}</AdminLink>
            </>
          )}
        </nav>
        <div className="flex flex-col gap-4 md:mt-auto">
          <LanguageSwitcher />
          <p className="truncate text-sm text-muted-foreground">{labelOf(user)}</p>
          <Link href="/security" className="text-sm text-primary underline underline-offset-4">
            {security('title')}
          </Link>
          <Link href="/" className="text-sm text-primary underline underline-offset-4">
            {t('backToApp')}
          </Link>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <AiReadyProvider ready={Boolean(process.env.ANTHROPIC_API_KEY)}>{children}</AiReadyProvider>
      </main>
    </div>
  )
}
