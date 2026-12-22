// Draws the app's icons: node scripts/make-icons.ts. Only needed after changing the drawing below.
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const BLUE = '#10559a'

/** A T whose bar is a barbell. `scale` leaves room for phones that cut icons into circles. */
const drawing = (scale: number, corner: number) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${corner}" fill="${BLUE}"/>
  <g fill="#fff" transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <rect x="76" y="158" width="360" height="44" rx="10"/>
    <rect x="112" y="100" width="48" height="160" rx="16"/>
    <rect x="352" y="100" width="48" height="160" rx="16"/>
    <rect x="226" y="158" width="60" height="254" rx="16"/>
  </g>
</svg>`

const browser = await chromium.launch()
async function png(size: number, scale: number, corner: number) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px}</style>${drawing(scale, corner)}`)
  const image = await page.screenshot({ omitBackground: true })
  await page.close()
  return image
}

for (const [name, size, scale, corner] of [
  ['icon-192', 192, 1, 112],
  ['icon-512', 512, 1, 112],
  ['maskable-512', 512, 0.8, 0],
  // iPhones round the corners themselves.
  ['apple-180', 180, 0.95, 0],
] as const) {
  writeFileSync(`public/icons/${name}.png`, await png(size, scale, corner))
}

// An .ico file is a short list of pictures: a header, one line for each, then the PNGs.
const sizes = [32, 48]
const pictures = await Promise.all(sizes.map((size) => png(size, 1.1, 96)))
const header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
sizes.forEach((size, index) => {
  const line = 6 + 16 * index
  header.writeUInt8(size, line)
  header.writeUInt8(size, line + 1)
  header.writeUInt16LE(1, line + 4)
  header.writeUInt16LE(32, line + 6)
  header.writeUInt32LE(pictures[index].length, line + 8)
  header.writeUInt32LE(offset, line + 12)
  offset += pictures[index].length
})
writeFileSync('src/app/favicon.ico', Buffer.concat([header, ...pictures]))
await browser.close()
