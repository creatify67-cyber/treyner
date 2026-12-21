import { useId, type ComponentProps } from 'react'

type Props = ComponentProps<'input'> & { label: string; hint?: string; error?: string }

export function TextField({ label, hint, error, ...input }: Props) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        // Read out after the field's name, not as part of it.
        aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
        aria-invalid={error ? true : undefined}
        // An iPhone draws a date as wide as it likes, unless it gives up its native shape.
        className="h-11 w-full min-w-0 [&[type^=date]]:appearance-none rounded-lg border border-input aria-invalid:border-destructive bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {hint && <p id={`${id}-hint`}>{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
