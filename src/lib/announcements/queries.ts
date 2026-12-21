import 'server-only'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { visitorSupabase } from '@/lib/content/client'
import { bodyTextColumns } from '@/lib/content/save-text'
import { isId } from '@/lib/exercises/parse'
import { createServerSupabase } from '@/lib/supabase/server'
import { pickName } from '@/lib/workouts/queries'
import type { WorkoutText } from '@/lib/workouts/types'
import { announcementState } from './state'
import type { AdminAnnouncement, Announcement, AnnouncementRow } from './types'

/** The current ones for whoever is asking, newest first. The database picks them. */
export async function listCurrentAnnouncements(): Promise<Announcement[]> {
  const db = (await getCurrentUser()) ? await createServerSupabase() : await visitorSupabase()
  const result = await db?.from('current_announcements').select('id, texts').order('starts_at', { ascending: false }).limit(10)
  // Home is worth more than its banner.
  return (result?.data ?? []) as Announcement[]
}

export async function listAdminAnnouncements(locale: Locale): Promise<AnnouncementRow[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('announcements')
    .select('id, audience, starts_at, ends_at, status, announcement_translations (language, title)')
    .is('deleted_at', null)
    .order('starts_at', { ascending: false })
    .overrideTypes<
      (Omit<AnnouncementRow, 'title' | 'state'> & { announcement_translations: { language: Locale; title: string }[] })[],
      { merge: false }
    >()
  if (error) throw new Error(`Could not load announcements: ${error.message}`)
  return data.map(({ announcement_translations, ...row }) => ({
    ...row,
    state: announcementState(row, Date.now()),
    title: pickName(announcement_translations.map(({ language, title }) => ({ language, name: title })), locale, '') || null,
  }))
}

export async function getAnnouncement(id: string): Promise<AdminAnnouncement | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('announcements')
    .select(`id, audience, starts_at, ends_at, status, updated_at, announcement_translations (${bodyTextColumns})`)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
    .overrideTypes<Omit<AdminAnnouncement, 'translations' | 'state'> & { announcement_translations: WorkoutText[] }, { merge: false }>()
  if (error) throw new Error(`Could not load the announcement: ${error.message}`)
  if (!data) return null
  const { announcement_translations, ...announcement } = data
  return {
    ...announcement,
    state: announcementState(announcement, Date.now()),
    translations: Object.fromEntries(announcement_translations.map((text) => [text.language, text])),
  }
}
