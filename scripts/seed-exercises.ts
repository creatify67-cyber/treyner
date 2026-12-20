// Adds the exercises and their pictures to Supabase. Safe to run again.
import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { seedExercises } from '../src/lib/import/seed.ts'
import { loadImport } from './import-data.ts'

const bucket = 'exercise-art'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first')
}
const supabase = createClient(url, key, { auth: { persistSession: false } })

const { items } = loadImport()

const result = await seedExercises(
  {
    importBatch: async (batch) => {
      const { data, error } = await supabase.rpc('import_exercises', { items: batch })
      if (error) throw new Error(`Import failed: ${error.message}`)
      return data
    },
  },
  items,
)
console.log(`Exercises: ${result.inserted} added, ${result.skipped} already there`)

const existing = new Set<string>()
for (let offset = 0; ; offset += 1000) {
  const { data, error } = await supabase.storage.from(bucket).list('repdb', { limit: 1000, offset })
  if (error) throw new Error(`Could not list pictures: ${error.message}`)
  for (const file of data) existing.add(`repdb/${file.name}`)
  if (data.length < 1000) break
}

const missing = items
  .filter((item) => item.artSource === 'repdb')
  .flatMap((item) => item.artFrames)
  .filter((path) => !existing.has(path))

const queue = missing.values()
await Promise.all(
  Array.from({ length: 10 }, async () => {
    for (const path of queue) {
      const file = await readFile(new URL(`../data/repdb/images/flat/${path.replace('repdb/', '')}`, import.meta.url))
      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, file, { contentType: 'image/webp', cacheControl: '2592000', upsert: true })
      if (error) throw new Error(`Could not upload ${path}: ${error.message}`)
    }
  }),
)
console.log(`Pictures: ${missing.length} uploaded, ${existing.size} already there`)
