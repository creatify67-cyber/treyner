import { daysBetween } from './days'

type Point = { day: string; value: number }

// In hundredths, the finest a value can be, so no step picks up decimal dust.
const steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000]

/** Round axis steps around the values, and where a day and a value stand between 0 and 1. */
export function chartScale(points: readonly Point[], from: string, to: string) {
  const values = points.map((point) => Math.round(point.value * 100))
  const [min, max] = [Math.min(...values), Math.max(...values)]
  const lowest = (step: number) => Math.floor(min / step)
  const highest = (step: number) => Math.ceil(max / step)
  const step = min === max ? 50 : (steps.find((size) => highest(size) - lowest(size) <= 4) ?? steps.at(-1)!)
  let [first, last] = [lowest(step), highest(step)]
  if (last - first < 2) [first, last] = [first - 1, last + 1]

  const [low, high] = [(first * step) / 100, (last * step) / 100]
  const length = daysBetween(from, to)
  return {
    ticks: Array.from({ length: last - first + 1 }, (_, index) => ((first + index) * step) / 100),
    low,
    high,
    x: (day: string) => (length === 0 ? 1 : daysBetween(from, day) / length),
    y: (value: number) => (value - low) / (high - low),
  }
}
