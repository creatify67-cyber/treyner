'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'

type Props = { label: string; sure: string; keep: string; disabled?: boolean; onSure: () => void }

/** A button that asks once more before it does something hard to take back. */
export function SureButton({ label, sure, keep, disabled, onSure }: Props) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <Button type="button" variant="outline" className="h-11 px-4 text-base" disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    )
  }
  return (
    <span className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="destructive"
        className="h-11 px-4 text-base"
        disabled={disabled}
        autoFocus
        onClick={() => {
          setAsking(false)
          onSure()
        }}
      >
        {sure}
      </Button>
      <Button type="button" variant="outline" className="h-11 px-4 text-base" disabled={disabled} onClick={() => setAsking(false)}>
        {keep}
      </Button>
    </span>
  )
}
