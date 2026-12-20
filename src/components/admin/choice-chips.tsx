type Props<T extends string> = {
  legend: string
  options: { value: T; label: string }[]
  chosen: T[]
  onChange: (chosen: T[]) => void
}

export function ChoiceChips<T extends string>({ legend, options, chosen, onChange }: Props<T>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="flex min-h-10 cursor-pointer items-center rounded-lg border border-input px-3 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={chosen.includes(value)}
              onChange={(event) =>
                onChange(event.target.checked ? [...chosen, value] : chosen.filter((item) => item !== value))
              }
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
