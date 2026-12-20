type Props = {
  testId: string
  label: string
  value: string
  options: { value: string; label: string; lang?: string }[]
  disabled?: boolean
  onChange: (value: string) => void
}

export function SelectField({ testId, label, value, options, disabled, onChange }: Props) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground">
      {label}
      <select
        data-testid={testId}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} lang={option.lang}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
