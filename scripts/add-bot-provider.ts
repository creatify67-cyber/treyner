// Tells Supabase to accept the people our Telegram bot vouches for: npm run bot:provider
// Run it once, after the site with the bot is live, because Supabase looks the site up. Safe to run again.
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import { AUDIENCE } from '../src/lib/telegram/keys.ts'

const IDENTIFIER = 'custom:telegram-bot'
const ISSUER = 'https://treyner.vercel.app/api/telegram'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are missing in .env.local')

const { customProviders } = createClient(url, key, { auth: { persistSession: false } }).auth.admin
const { data, error } = await customProviders.listProviders()
if (error) throw error
const settings = { name: 'Telegram', client_id: AUDIENCE, issuer: ISSUER, scopes: ['openid', 'profile'], email_optional: true, enabled: true }
const known = (data.providers ?? []).some(({ identifier }) => identifier === IDENTIFIER)
const saved = known
  ? await customProviders.updateProvider(IDENTIFIER, settings)
  // Supabase wants a secret for going there and back, which nobody does here. So nobody has to know it.
  : await customProviders.createProvider({ ...settings, provider_type: 'oidc', identifier: IDENTIFIER, client_secret: randomBytes(32).toString('base64url') })
if (saved.error) throw saved.error
console.log(`Supabase accepts ${IDENTIFIER}, checked against ${ISSUER}.`)
