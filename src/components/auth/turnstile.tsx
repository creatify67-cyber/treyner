'use client'

import { useLocale } from 'next-intl'
import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

type Api = { render: (box: HTMLElement, options: object) => string; reset: (id: string) => void; remove: (id: string) => void }
const api = () => (window as Window & { turnstile?: Api }).turnstile

/**
 * Cloudflare's check against bots, inside a form. It puts its answer into the form as
 * `cf-turnstile-response`. Each answer works once, so `attempt` has to change after every try.
 * Nothing at all until a key is set.
 */
export function Turnstile({ attempt }: { attempt: unknown }) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const locale = useLocale()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!ready || !box.current || !SITE_KEY) return
    // Cloudflare has no Uzbek; "auto" then follows the browser.
    const id = api()?.render(box.current, { sitekey: SITE_KEY, language: locale === 'uz' ? 'auto' : locale, size: 'flexible' })
    widget.current = id ?? null
    return () => {
      if (id) api()?.remove(id)
      widget.current = null
    }
  }, [ready, locale])

  useEffect(() => {
    if (widget.current) api()?.reset(widget.current)
  }, [attempt])

  if (!SITE_KEY) return null
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} />
      <div ref={box} className="min-h-[65px]" />
    </>
  )
}
