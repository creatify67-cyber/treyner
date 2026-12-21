import { describe, expect, test } from 'vitest'
import { parseTranslateInput, translateText } from '@/lib/ai/translate'

const input = { from: 'en', to: 'uz', title: 'Why warm up', text: 'Two lines.\n\n- one\n- two' } as const

/** Stands in for the network: remembers what was asked and gives one answer. */
function network(answer: object | string, status = 200) {
  const asked: { url: string; headers: Headers; body: Record<string, unknown> }[] = []
  const fetcher: typeof fetch = async (url, init) => {
    asked.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status })
  }
  return { asked, fetcher }
}
const message = (text: string, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] })
const good = JSON.stringify({ title: 'Nega badan qizdirish kerak', text: 'Ikki qator.\n\n- bir\n- ikki' })

describe('translateText', () => {
  test('asks once, with our words as data and the shape of the answer fixed', async () => {
    const { asked, fetcher } = network(message(good))
    expect(await translateText(input, 'a-key', fetcher)).toEqual({ title: 'Nega badan qizdirish kerak', text: 'Ikki qator.\n\n- bir\n- ikki' })
    expect(asked).toHaveLength(1)
    const [{ url, headers, body }] = asked
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(headers.get('x-api-key')).toBe('a-key')
    expect(body.model).toBe('claude-opus-5-5')
    expect(body.messages).toEqual([{ role: 'user', content: JSON.stringify({ title: input.title, text: input.text }) }])
    expect(body.system).toContain('from English to Uzbek')
    expect(body.output_config).toMatchObject({ format: { type: 'json_schema', schema: { required: ['title', 'text'], additionalProperties: false } } })
  })
  test.each([
    ['a refusal', message(good, 'refusal'), 200],
    ['an answer that was cut off', message(good.slice(0, 30), 'max_tokens'), 200],
    ['something that is not JSON', message('Sure! Here it is'), 200],
    ['an empty title', message(JSON.stringify({ title: ' ', text: 'x' })), 200],
    ['a title that is too long', message(JSON.stringify({ title: 'x'.repeat(121), text: 'x' })), 200],
    ['no content', { stop_reason: 'end_turn' }, 200],
    ['an error', { type: 'error', error: { type: 'rate_limit_error' } }, 429],
    ['a broken answer', '<html>', 502],
  ])('%s gives nothing', async (_, answer, status) => {
    expect(await translateText(input, 'k', network(answer, status).fetcher)).toBeNull()
  })
  test('a lost connection gives nothing', async () => {
    const fetcher: typeof fetch = async () => {
      throw new TypeError('fetch failed')
    }
    expect(await translateText(input, 'k', fetcher)).toBeNull()
  })
})

describe('parseTranslateInput', () => {
  test('takes a title and text in two different languages of ours', () => {
    expect(parseTranslateInput(input)).toEqual(input)
    expect(parseTranslateInput({ ...input, text: '' })).toEqual({ ...input, text: '' })
  })
  test.each([{ to: 'en' }, { to: 'de' }, { from: 'x' }, { title: ' ' }, { title: 'x'.repeat(121) }, { text: 'x'.repeat(5001) }, { text: null }])('refuses %j', (part) =>
    expect(parseTranslateInput({ ...input, ...part })).toBeNull(),
  )
})
