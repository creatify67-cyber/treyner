import { describe, expect, test } from 'vitest'
import { authProblem } from '@/lib/auth/auth-problem'
import { safeNextPath } from '@/lib/auth/safe-next-path'

describe('safeNextPath keeps people on our site', () => {
  test.each(['/admin', '/ru/admin/exercises?q=1', '/'])('keeps %s', (path) =>
    expect(safeNextPath(path)).toBe(path))

  test.each([
    null,
    '',
    'admin',
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    'javascript:alert(1)',
    '/.//evil.test',
    '/x/..//evil.test',
    '/%2e//evil.test',
  ])('replaces %j with home', (path) => expect(safeNextPath(path)).toBe('/'))
})

describe('authProblem explains what went wrong', () => {
  test.each([
    ['invalid_credentials', 'wrongCredentials'],
    ['email_not_confirmed', 'notConfirmed'],
    ['weak_password', 'weakPassword'],
    ['same_password', 'samePassword'],
    ['over_email_send_rate_limit', 'tooMany'],
    ['over_request_rate_limit', 'tooMany'],
    ['email_address_invalid', 'badEmail'],
    ['mfa_verification_failed', 'wrongCode'],
    ['something_new', 'unknown'],
    [undefined, 'unknown'],
  ])('%s becomes %s', (code, problem) => expect(authProblem({ code })).toBe(problem))
})
