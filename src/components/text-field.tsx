import type { ComponentProps } from 'react'

type Props = ComponentProps<'input'> & { label: string; hint?: string }

export function TextField({ label, hint, ...input }: Props) {
  return (
    <label className="flex flex-col gap-1 text-sm text-muted-foreground">
      {label}
      <input
        {...input}
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {hint && <span>{hint}</span>}
    </label>
  )
}
