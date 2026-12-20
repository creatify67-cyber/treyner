import { useId, type ComponentProps } from 'react'

type Props = ComponentProps<'input'> & { label: string; hint?: string }

export function TextField({ label, hint, ...input }: Props) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        // Read out after the field's name, not as part of it.
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}
