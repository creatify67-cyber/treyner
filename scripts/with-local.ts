// Runs a command against the copy of Supabase on this computer: `npm run local -- next dev`.
// The values set here win over .env.local, so the live project is never touched.
import { execFileSync, spawn } from 'node:child_process'

const [command, ...args] = process.argv.slice(2)
if (!command) throw new Error('Say what to run, for example: npm run local -- next dev')

const { env } = JSON.parse(execFileSync('npx', ['supabase', 'status', '--output-format', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
if (!env.API_URL) throw new Error('The local Supabase is not running. Start it with: npm run db:start')

const child = spawn('npx', [command, ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: env.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: env.SECRET_KEY,
    // The stand-ins for Telegram and Google. See supabase/config.jsonc.
    TELEGRAM_PROVIDER: 'keycloak',
    GOOGLE_PROVIDER: 'gitlab',
  },
})
child.on('exit', (code) => process.exit(code ?? 1))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => child.kill(signal))
