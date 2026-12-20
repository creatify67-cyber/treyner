export type TranslationText = {
  name: string
  cues: string[]
  common_mistake: string | null
  breathing_cue: string | null
  review_status: 'draft' | 'reviewed'
}

export const translationStates = ['missing', 'incomplete', 'needs-review', 'reviewed'] as const
export type TranslationState = (typeof translationStates)[number]

const filled = (text: string | null) => !!text?.trim()

/** How far along one language is. Same as private.translation_state in the database. */
export function translationStatus(text: TranslationText | null): TranslationState {
  if (!text) return 'missing'
  const complete =
    filled(text.name) &&
    text.cues.length === 3 &&
    text.cues.every(filled) &&
    filled(text.common_mistake) &&
    filled(text.breathing_cue)
  if (!complete) return 'incomplete'
  return text.review_status === 'draft' ? 'needs-review' : 'reviewed'
}
