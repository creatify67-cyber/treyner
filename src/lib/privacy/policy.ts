/** The date of the text people agree to. Change it whenever the meaning of the policy changes. */
export const PRIVACY_VERSION = '2026-12-27'

/**
 * Who answers for the data, and where people write. Until both are filled in, the page calls itself
 * a draft, and the app must not be opened to the public.
 */
export const operator: { name: string; email: string } | null = null
