import { expect, test } from 'vitest'
import { changes, linkOf, nameOf } from '@/lib/audit/changes'

test('an edit lists only the fields that changed', () => {
  const before = { id: '1', category: 'core', equipment: ['band'], tempo: { up: 1, down: 2 }, updated_at: 'a' }
  const after = { id: '1', category: 'legs', equipment: ['band'], tempo: { down: 2, up: 1 }, updated_at: 'b' }
  expect(changes(before, after)).toEqual([{ field: 'category', before: 'core', after: 'legs' }])
})
test('order in a list matters, and empty values are shown as nothing', () => {
  expect(changes({ cues: ['a', 'b'], met: null }, { cues: ['b', 'a'], met: 3.5 })).toEqual([
    { field: 'cues', before: '["a","b"]', after: '["b","a"]' },
    { field: 'met', before: '', after: '3.5' },
  ])
})
test('something new or removed lists what it held', () => {
  const row = { id: '1', title: 'Hi', body: null, created_at: 'x', updated_at: 'y' }
  expect(changes(null, row)).toEqual([
    { field: 'id', before: '', after: '1' },
    { field: 'title', before: '', after: 'Hi' },
  ])
  expect(changes(row, null)).toEqual([
    { field: 'id', before: '1', after: '' },
    { field: 'title', before: 'Hi', after: '' },
  ])
  expect(changes(null, null)).toEqual([])
})
test('a row is named by its title, name or address', () => {
  expect(nameOf({ before: null, after: { slug: 'plank', name: 'Planka' } })).toBe('Planka')
  expect(nameOf({ before: { title: 'Old' }, after: null })).toBe('Old')
  expect(nameOf({ before: null, after: { slug: 'plank' } })).toBe('plank')
  expect(nameOf({ before: null, after: { role: 'editor' } })).toBeNull()
})
test('content and people can be opened from their entry', () => {
  const id = '6f1c2f0e-58a5-4f0b-9f0e-1f0d6f1c2f0e'
  expect(linkOf('exercises', id)).toBe(`/admin/exercises/${id}`)
  expect(linkOf('exercise_translations', `${id}:uz`)).toBe(`/admin/exercises/${id}`)
  expect(linkOf('plan_days', `${id}:12`)).toBe(`/admin/plans/${id}`)
  expect(linkOf('user_roles', id)).toBe(`/admin/users/${id}`)
  expect(linkOf('app_settings', 'app')).toBe('/admin/settings')
  // Items carry their own id, not the workout's.
  expect(linkOf('workout_items', id)).toBeNull()
  expect(linkOf('users', 'all')).toBeNull()
})
