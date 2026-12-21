'use client'

import { useState, type KeyboardEvent, type ReactNode } from 'react'

type Tab = { id: string; label: string; panel: ReactNode }

export function EditorTabs({ tabs, first }: { tabs: Tab[]; first: string }) {
  const [open, setOpen] = useState(first)
  const moveWithArrows = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = tabs[(tabs.findIndex((tab) => tab.id === open) + step + tabs.length) % tabs.length].id
    setOpen(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-1 border-b" onKeyDown={moveWithArrows}>
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={id === open}
            aria-controls={`panel-${id}`}
            tabIndex={id === open ? 0 : -1}
            onClick={() => setOpen(id)}
            className="-mb-px border-b-2 border-transparent px-4 py-3 text-muted-foreground hover:text-foreground aria-selected:border-primary aria-selected:text-foreground"
          >
            {label}
          </button>
        ))}
      </div>
      {/* Every panel stays mounted, so switching tabs never loses what was typed. */}
      {tabs.map(({ id, panel }) => (
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={id !== open}>
          {panel}
        </div>
      ))}
    </>
  )
}
