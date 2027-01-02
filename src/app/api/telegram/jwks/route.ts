import { connection } from 'next/server'
import { telegramConfig } from '@/lib/telegram/config'
import { publicKey } from '@/lib/telegram/keys'

/** The public key with which Supabase checks who signed somebody in. */
export async function GET() {
  // The key belongs to the running site, not to the build.
  await connection()
  const config = telegramConfig()
  return config ? Response.json({ keys: [publicKey(config.key)] }) : new Response(null, { status: 503 })
}
