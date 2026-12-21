import { useId } from 'react'
import { cn } from '@/lib/utils'

type Option = { value: string; label: string; hint?: string }
type Props = {
  /** The id of the question these answer. */
  question: string
  options: Option[]
  chosen: readonly string[]
  /** Radio buttons when only one may be chosen. */
  single?: boolean
  /** Short answers side by side. */
  row?: boolean
  onChange: (chosen: string[]) => void
}

/** Big answers to tap, which are ordinary radio buttons or checkboxes underneath. */
export function Choices({ question, options, chosen, single = false, row = false, onChange }: Props) {
  const name = useId()
  return (
    <div role={single ? 'radiogroup' : 'group'} aria-labelledby={question} className={row ? 'grid grid-cols-7 gap-1' : 'flex flex-col gap-3'}>
      {options.map(({ value, label, hint }) => (
        <label
          key={value}
          className={cn(
            'relative flex cursor-pointer rounded-xl border bg-card has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
            row ? 'min-h-12 items-center justify-center text-lg font-semibold' : 'min-h-14 flex-col justify-center px-4 py-3',
          )}
        >
          <input
            type={single ? 'radio' : 'checkbox'}
            name={name}
            // Lies over the whole answer, so a finger or a screen reader finds it anywhere on it.
            className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
            aria-label={label}
            aria-describedby={hint ? `${name}-${value}` : undefined}
            checked={chosen.includes(value)}
            onChange={(event) =>
              onChange(single ? [value] : event.target.checked ? [...chosen, value] : chosen.filter((item) => item !== value))
            }
          />
          <span className={row ? undefined : 'text-lg font-semibold'}>{label}</span>
          {hint && (
            <span id={`${name}-${value}`} className="text-sm opacity-80">
              {hint}
            </span>
          )}
        </label>
      ))}
    </div>
  )
}
