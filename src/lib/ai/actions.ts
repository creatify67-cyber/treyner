'use server'

import { isStaff } from '@/lib/exercises/staff-save'
import { parseTranslateInput, translateText } from './translate'

/** A draft for a person to read and correct. It is not saved here. */
export async function draftTranslation(input: unknown): Promise<{ title: string; text: string } | null> {
  const key = process.env.ANTHROPIC_API_KEY
  const parsed = parseTranslateInput(input)
  if (!key || !parsed || !(await isStaff())) return null
  return translateText(parsed, key)
}
