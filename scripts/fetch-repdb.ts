// Downloads RepDB's free tier into data/repdb, which is never committed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { loadImport } from './import-data.ts'

const url = 'https://cdn.repdb.co/repdb-assets/site/repdb-free.zip'
const folder = new URL('../data/repdb/', import.meta.url).pathname
const zip = `${folder}free.zip`

mkdirSync(folder, { recursive: true })
const response = await fetch(url)
if (!response.ok) throw new Error(`RepDB download failed: ${response.status}`)
writeFileSync(zip, Buffer.from(await response.arrayBuffer()))

// Only the data and flat pictures. The licence bars us from using premium-samples/.
execFileSync('unzip', ['-q', '-o', zip, 'free.json', 'LICENSE.md', 'images/flat/*', '-d', folder])
rmSync(zip)

const { items, launch } = loadImport()
console.log(`${readdirSync(`${folder}images/flat`).length} pictures, ${items.length} exercises, ${launch.length} for launch`)
