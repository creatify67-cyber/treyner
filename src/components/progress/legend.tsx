/** What the heat steps stand for. `from` is the step of the first label. */
export function Legend({ title, labels, from }: { title: string; labels: string[]; from: number }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
      <span>{title}</span>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {labels.map((label, index) => (
          <span key={label} className="flex items-center gap-1">
            <span aria-hidden className="size-3 rounded-[3px]" style={{ background: `var(--heat-${from + index})` }} />
            {label}
          </span>
        ))}
      </span>
    </div>
  )
}
