import { createHash, createHmac, createPrivateKey, createPublicKey, sign } from 'node:crypto'

// Everything secret about signing in with the bot comes out of one key, SIGN_IN_KEY. The bot's own token is
// not enough to sign anybody in. Used by the site and by scripts/set-up-bot.ts.

const derive = (key: string, use: string) => createHmac('sha256', key).update(use).digest()

/** Telegram repeats it with every message, so nobody else can speak as Telegram. */
export const webhookSecret = (key: string) => derive(key, 'telegram webhook').toString('hex')
/** What the database asks for before it takes or checks a code. */
export const databasePass = (key: string) => derive(key, 'telegram codes').toString('hex')
export const passHash = (pass: string) => createHash('sha256').update(pass).digest('hex')
/** What the database keeps instead of the code. */
export const codeHash = (key: string, request: string, code: string) => derive(key, `code ${request} ${code}`).toString('hex')

/** What Supabase calls this site when it checks who signed the person in. */
export const AUDIENCE = 'treyner'
export const ALGORITHM = 'EdDSA'

// An Ed25519 key is any 32 bytes behind this fixed start.
const PKCS8_START = Buffer.from('302e020100300506032b657004220420', 'hex')
const signingKey = (key: string) =>
  createPrivateKey({ key: Buffer.concat([PKCS8_START, derive(key, 'id token')]), format: 'der', type: 'pkcs8' })

/** The public half, with which Supabase checks the signature. */
export function publicKey(key: string) {
  const jwk = createPublicKey(signingKey(key)).export({ format: 'jwk' })
  return { ...jwk, alg: ALGORITHM, use: 'sig', kid: createHash('sha256').update(String(jwk.x)).digest('hex').slice(0, 16) }
}

export type TelegramPerson = { id: string; name: string; username: string | null }

/** A note to Supabase, good for two minutes: this is who gave the right code. */
export function idToken(key: string, issuer: string, person: TelegramPerson, now = Date.now()) {
  const pack = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
  const iat = Math.floor(now / 1000)
  const content = `${pack({ alg: ALGORITHM, typ: 'JWT', kid: publicKey(key).kid })}.${pack({
    iss: issuer,
    aud: AUDIENCE,
    sub: person.id,
    iat,
    exp: iat + 120,
    name: person.name,
    ...(person.username && { preferred_username: person.username }),
  })}`
  return `${content}.${sign(null, Buffer.from(content), signingKey(key)).toString('base64url')}`
}
