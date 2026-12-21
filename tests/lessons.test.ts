import { describe, expect, test } from 'vitest'
import { lessonBlocks } from '@/lib/lessons/body'
import { parseLesson, parseNewLesson } from '@/lib/lessons/parse'

const id = '6f1c2f0e-58a5-4f0b-9f0e-1f0d6f1c2f0e'

describe('lessonBlocks', () => {
  test('an empty line starts a new paragraph, a single one does not', () => {
    expect(lessonBlocks('One\nstill one\n\n\nTwo\r\n\r\nThree')).toEqual([
      { kind: 'text', text: 'One still one' },
      { kind: 'text', text: 'Two' },
      { kind: 'text', text: 'Three' },
    ])
  })
  test('lines that start with a dash are a list, also right after a sentence', () => {
    expect(lessonBlocks('Before:\n- one\n-  two\nafter\n\n- three')).toEqual([
      { kind: 'text', text: 'Before:' },
      { kind: 'list', items: ['one', 'two'] },
      { kind: 'text', text: 'after' },
      { kind: 'list', items: ['three'] },
    ])
  })
  test('a dash inside a word or a number is only text', () => {
    expect(lessonBlocks('-5 degrees\nwell-known')).toEqual([{ kind: 'text', text: '-5 degrees well-known' }])
  })
  test('nothing gives nothing', () => expect(lessonBlocks(' \n\n ')).toEqual([]))
})

describe('what editors send', () => {
  const good = { id, slug: 'How a Squat works', position: 2, exerciseId: null, mainMuscles: ['quads'], helperMuscles: ['glutes'] }
  test('is tidied', () => {
    expect(parseNewLesson({ slug: ' Why warm-up? ' })).toEqual({ slug: 'why-warm-up' })
    expect(parseLesson(good)).toEqual({ id, slug: 'how-a-squat-works', position: 2, exercise_id: null, main_muscles: ['quads'], helper_muscles: ['glutes'] })
    expect(parseLesson({ ...good, exerciseId: id })?.exercise_id).toBe(id)
  })
  test('a muscle is main or helper, not both', () => {
    expect(parseLesson({ ...good, helperMuscles: ['quads', 'glutes'] })?.helper_muscles).toEqual(['glutes'])
  })
  test.each([{ slug: '???' }, { position: -1 }, { position: 1000 }, { position: 1.5 }, { exerciseId: 'x' }, { mainMuscles: ['heart'] }, { helperMuscles: null }])(
    'refuses %j',
    (part) => expect(parseLesson({ ...good, ...part })).toBeNull(),
  )
})
