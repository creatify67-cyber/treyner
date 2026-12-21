'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = { title: string; children: ReactNode; actions: ReactNode }

/** A full-screen layer over the player. Focus moves to its title, so screen readers start there. */
export function Sheet({ title, children, actions }: Props) {
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-20 flex flex-col bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 overflow-y-auto px-4 py-6">
        <h2 id={titleId} ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
          {title}
        </h2>
        {children}
      </div>
      <div className="mx-auto flex w-full max-w-xl gap-3 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {actions}
      </div>
    </div>
  )
}
