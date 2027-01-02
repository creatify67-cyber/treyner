import { connection } from 'next/server'
import { telegramConfig } from '@/lib/telegram/config'
import { ALGORITHM } from '@/lib/telegram/keys'

/**
 * Where Supabase looks up this site as a place that signs people in. Only the key is used: nobody is ever
 * sent to the two addresses that the format also asks for.
 */
export async function GET() {
  await connection()
  const config = telegramConfig()
  if (!config) return new Response(null, { status: 503 })
  const { issuer } = config
  return Response.json({
    issuer,
    authorization_endpoint: `${issuer}/none`,
    token_endpoint: `${issuer}/none`,
    jwks_uri: `${issuer}/jwks`,
    response_types_supported: ['id_token'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: [ALGORITHM],
  })
}
