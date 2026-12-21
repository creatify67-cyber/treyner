import { getTranslations } from 'next-intl/server'
import { NewLessonForm } from '@/components/admin/new-lesson-form'
import { Link } from '@/i18n/navigation'
import { requireRole } from '@/lib/auth/require-role'

export const instant = false

export default async function NewLessonPage() {
  await requireRole(['editor', 'admin'])
  const t = await getTranslations('Lessons')
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/lessons" className="self-start text-primary underline underline-offset-4">
        {t('title')}
      </Link>
      <h1 className="text-3xl font-bold">{t('new')}</h1>
      <NewLessonForm />
    </div>
  )
}
