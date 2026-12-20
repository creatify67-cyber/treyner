import { getLocale } from 'next-intl/server'
import { redirect } from '@/i18n/navigation'

export const instant = false

export default async function AdminPage() {
  redirect({ href: '/admin/exercises', locale: await getLocale() })
}
