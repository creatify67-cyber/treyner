/** Ticks for a chart of counts: whole numbers from zero to at least the highest, four steps at most. */
export function barScale(values: readonly number[]): { ticks: number[]; high: number } {
  const max = Math.max(1, ...values)
  let step = 1
  for (let size = 1; Math.ceil(max / step) > 4; size *= 10) {
    step = [2 * size, 5 * size, 10 * size].find((option) => Math.ceil(max / option) <= 4) ?? 10 * size
  }
  const count = Math.ceil(max / step)
  return { ticks: Array.from({ length: count + 1 }, (_, index) => index * step), high: count * step }
}
