import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { signOut } from '@/lib/auth/actions'

export function SignOutButton() {
  const t = useTranslations('Account')
  const locale = useLocale()

  return (
    <form action={signOut}>
      <input type="hidden" name="locale" value={locale} />
      <Button type="submit" variant="outline" className="h-11 px-4 text-base">
        {t('signOut')}
      </Button>
    </form>
  )
}
