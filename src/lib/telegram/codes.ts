import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { randomInt } from 'node:crypto'
import { supabaseConfig } from '@/lib/supabase/config'
import { telegramConfig } from './config'
import { codeHash, databasePass, type TelegramPerson } from './keys'

/** As nobody in particular: what opens these two functions is the pass, not who is signed in. */
async function ask<T>(name: 'telegram_code' | 'telegram_answer', values: object) {
  const [supabase, telegram] = [supabaseConfig(), telegramConfig()]
  if (!supabase || !telegram) throw new Error('The keys of the bot are missing. See README.md, "Signing in".')
  const db = createClient(supabase.url, supabase.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const { data, error } = await db.rpc(name, { pass: databasePass(telegram.key), ...values })
  if (error) throw new Error(error.message)
  return data as T
}

export async function newCode(request: string, person: TelegramPerson) {
  const code = String(randomInt(1_000_000)).padStart(6, '0')
  const status = await ask<'sent' | 'wait' | 'taken'>('telegram_code', {
    request,
    telegram_id: person.id,
    name: person.name,
    username: person.username,
    code: codeHash(telegramConfig()!.key, request, code),
  })
  return status === 'sent' ? { status, code } : { status }
}

export const checkCode = (request: string, code: string) =>
  ask<{ status: 'right'; person: TelegramPerson } | { status: 'wrong' | 'old' }>('telegram_answer', {
    request,
    code: codeHash(telegramConfig()!.key, request, code),
  })
