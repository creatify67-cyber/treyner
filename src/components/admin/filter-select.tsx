type Props = { name: string; label: string; value?: string; options: { value: string; label: string }[] }

export function FilterSelect({ name, label, value, options }: Props) {
  return (
    <label className="flex flex-col gap-1 text-sm text-muted-foreground">
      {label}
      <select
        name={name}
        defaultValue={value ?? ''}
        className="h-11 rounded-lg border border-input bg-card px-3 text-base text-foreground"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
