const problems = {
  invalid_credentials: 'wrongCredentials',
  email_not_confirmed: 'notConfirmed',
  weak_password: 'weakPassword',
  same_password: 'samePassword',
  over_email_send_rate_limit: 'tooMany',
  over_request_rate_limit: 'tooMany',
  email_address_invalid: 'badEmail',
  mfa_verification_failed: 'wrongCode',
  otp_expired: 'wrongCode',
  captcha_failed: 'robot',
} as const

export type AuthProblem = (typeof problems)[keyof typeof problems] | 'oldCode' | 'disabled' | 'consent' | 'unknown'

/** Turns a Supabase error into the name of a translated message. */
export function authProblem({ code }: { code?: string }): AuthProblem {
  return problems[code as keyof typeof problems] ?? 'unknown'
}
