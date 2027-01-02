import { describe, expect, test } from 'vitest'
import { authProblem } from '@/lib/auth/auth-problem'
import { inAppBrowser, outsideAddress } from '@/lib/auth/in-app'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { ownWays, waysToAdd } from '@/lib/auth/ways'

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
    ['otp_expired', 'wrongCode'],
    ['captcha_failed', 'robot'],
    ['something_new', 'unknown'],
    [undefined, 'unknown'],
  ])('%s becomes %s', (code, problem) => expect(authProblem({ code })).toBe(problem))
})

describe('browsers inside other apps are recognised', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 8'
  const look = (userAgent: string, over: { standalone?: boolean; telegram?: boolean } = {}) => inAppBrowser({ userAgent, standalone: false, telegram: false, ...over })
  test.each([
    ['Safari', `${ios} Version/26.0 Mobile/15E148 Safari/604.1`, null],
    ['Chrome on an iPhone', `${ios} CriOS/140.0 Mobile/15E148 Safari/604.1`, null],
    ['Chrome on Android', `${android}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`, null],
    ['a computer', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', null],
    ['Instagram on an iPhone', `${ios} Mobile/22G86 Instagram 400.0.0 (iPhone15,2; iOS 18_7)`, 'ios'],
    ['Instagram on Android', `${android}; wv) AppleWebKit/537.36 Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Instagram 400.0.0`, 'android'],
    ['Telegram on Android', `${android}) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36 Telegram-Android/12.0 (Google Pixel 8)`, 'android'],
    ['any other app on an iPhone', `${ios} Mobile/15E148`, 'ios'],
  ])('%s', (_, userAgent, phone) => expect(look(userAgent)).toBe(phone))

  test('Telegram on an iPhone says so only to scripts', () => expect(look(`${ios} Version/26.0 Mobile/15E148 Safari/604.1`, { telegram: true })).toBe('ios'))
  test('the app on the home screen is not one of them', () => expect(look(`${ios} Mobile/15E148`, { standalone: true })).toBeNull())

  test('the address opens in the phone’s own browser, with where to go next', () => {
    const address = 'https://treyner.vercel.app/ru/sign-in?next=%2Fru%2Fhistory'
    expect(outsideAddress(address, 'ios')).toBe('x-safari-https://treyner.vercel.app/ru/sign-in?next=%2Fru%2Fhistory')
    expect(outsideAddress(address, 'android')).toMatch(/^intent:\/\/treyner\.vercel\.app\/ru\/sign-in\?next=%2Fru%2Fhistory#Intent;scheme=https;.*end$/)
    expect(outsideAddress(address, 'other')).toBeNull()
  })
})

describe('nobody can remove their last way in', () => {
  const flags = { lessons: false, challenges: true, telegram: true, google: true, emailSignUp: false }
  const removable = (ways: ('telegram' | 'google' | 'email')[], over = {}) =>
    ownWays(ways.map((way) => ({ way, name: null })), { ...flags, ...over }).filter((own) => own.removable).map(({ way }) => way)
  test.each([
    [['telegram'], []],
    [['email'], []],
    [['telegram', 'google'], ['telegram', 'google']],
    [['email', 'telegram'], ['telegram']],
  ] as const)('of %j, %j can go', (ways, gone) => expect(removable([...ways])).toEqual(gone))

  test('one that is switched off for everybody does not count as a way in', () => {
    expect(removable(['telegram', 'google'], { google: false })).toEqual(['google'])
  })
  test('only what is missing and switched on is offered', () => {
    expect(waysToAdd([{ way: 'email' }], flags)).toEqual(['telegram', 'google'])
    expect(waysToAdd([{ way: 'telegram' }], { ...flags, google: false })).toEqual([])
  })
})
