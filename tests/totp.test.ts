import { expect, test } from 'vitest'
import { totp } from './e2e/totp'

// The test values of RFC 6238, cut to six digits.
test.each([
  [59, '287082'],
  [1111111109, '081804'],
  [2000000000, '279037'],
])('the code at second %i is %s', (second, code) => {
  expect(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', second * 1000)).toBe(code)
})
