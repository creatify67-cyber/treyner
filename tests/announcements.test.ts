import { describe, expect, test } from 'vitest'
import { parseAnnouncement } from '@/lib/announcements/parse'
import { announcementState } from '@/lib/announcements/state'

const id = '6f1c2f0e-58a5-4f0b-9f0e-1f0d6f1c2f0e'

describe('announcementState', () => {
  const now = Date.parse('2026-12-21T10:00:00Z')
  const row = { status: 'published', starts_at: '2026-12-21T09:00:00+00:00', ends_at: null } as const
  test.each([
    [{ ...row, status: 'draft' as const }, 'draft'],
    [row, 'showing'],
    [{ ...row, starts_at: '2026-12-21T10:00:01+00:00' }, 'scheduled'],
    [{ ...row, ends_at: '2026-12-21T10:00:01+00:00' }, 'showing'],
    [{ ...row, ends_at: '2026-12-21T10:00:00+00:00' }, 'over'],
  ])('%j is %s', (given, state) => expect(announcementState(given, now)).toBe(state))
})

describe('parseAnnouncement', () => {
  const good = { id, audience: 'members', startsAt: '2026-12-22T09:00', endsAt: '' }
  test('takes Tashkent times', () => {
    expect(parseAnnouncement(good)).toEqual({ id, audience: 'members', starts_at: '2026-12-22T04:00:00.000Z', ends_at: null })
    expect(parseAnnouncement({ ...good, endsAt: '2026-12-22T09:01' })?.ends_at).toBe('2026-12-22T04:01:00.000Z')
  })
  test.each([
    { audience: 'editors' },
    { startsAt: '' },
    { startsAt: 'today' },
    { endsAt: '2026-12-22T09:00' },
    { endsAt: '2026-12-21T09:00' },
    { endsAt: null },
    { id: 'x' },
  ])('refuses %j', (part) => expect(parseAnnouncement({ ...good, ...part })).toBeNull())
})
