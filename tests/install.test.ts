import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { installWay } from '../src/lib/install/rules'

const phones = {
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  androidInApp: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 15; Mobile; rv:144.0) Gecko/144.0 Firefox/144.0',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iphoneInApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
}
const way = (userAgent: string, over: { standalone?: boolean; canAsk?: boolean; touchPoints?: number } = {}) =>
  installWay({ standalone: false, canAsk: false, touchPoints: 5, userAgent, ...over })

test('how the app is added depends on the browser', () => {
  expect(way(phones.android, { canAsk: true })).toBe('button')
  expect(way(phones.android)).toBe('menu')
  expect(way(phones.firefox)).toBe('menu')
  expect(way(phones.iphone)).toBe('iphone')
  // An iPad says it is a Mac; only its touch screen tells.
  expect(way(phones.mac)).toBe('iphone')
  expect(way(phones.mac, { touchPoints: 0 })).toBe('menu')
})

test('inside another app the site has to be opened in a browser first', () => {
  expect(way(phones.iphoneInApp)).toBe('in-app')
  expect(way(phones.androidInApp)).toBe('in-app')
})

test('an installed app offers nothing', () => {
  expect(way(phones.iphone, { standalone: true })).toBe('installed')
  expect(way(phones.android, { standalone: true, canAsk: true })).toBe('installed')
})

test.each([['icon-192', 192], ['icon-512', 512], ['maskable-512', 512], ['apple-180', 180]])('%s.png is %i pixels', (name, size) => {
  const png = readFileSync(`public/icons/${name}.png`)
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size])
})
