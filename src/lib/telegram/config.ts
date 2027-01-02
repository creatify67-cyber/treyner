/** The bot that sends the codes, and the channel people follow before they get one. Anybody can see both. */
export const BOT = 'treyner_login_bot'
export const CHANNEL = 'Salohiddinsvlog'

/** Null until the keys are set: `npm run bot:setup`. */
export function telegramConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const key = process.env.SIGN_IN_KEY
  if (!token || !key) return null
  return {
    token,
    key,
    api: process.env.TELEGRAM_API ?? 'https://api.telegram.org',
    /** Supabase knows the site by this address. It may stay when the site gets a domain of its own. */
    issuer: process.env.TELEGRAM_ISSUER ?? 'https://treyner.vercel.app/api/telegram',
  }
}
