import { useLocale } from 'next-intl'

const months = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const shortMonths = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']
const weekdays = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba']
const shortWeekdays = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan']

type DayStyle = 'full' | 'long' | 'month' | 'weekday'

const styles: Record<DayStyle, Intl.DateTimeFormatOptions> = {
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'short' },
  weekday: { weekday: 'short' },
}

function uzbekDay(date: Date, style: DayStyle) {
  const month = date.getUTCMonth()
  if (style === 'month') return shortMonths[month]
  if (style === 'weekday') return shortWeekdays[date.getUTCDay()]
  const long = `${date.getUTCDate()}-${months[month].toLowerCase()}, ${date.getUTCFullYear()}`
  return style === 'full' ? `${weekdays[date.getUTCDay()]}, ${long}` : long
}

/**
 * Dates, numbers and lists in one of our languages. Use this rather than `Intl` or next-intl's
 * formatter: Chrome has no Uzbek data and quietly shows "2026 M12 21" and "1,401.5" instead.
 */
export function formatFor(locale: string) {
  const uzbek = locale === 'uz'
  // Uzbek writes numbers the way Russian does.
  const numbers = uzbek ? 'ru' : locale
  return {
    number: (value: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(numbers, options).format(value),
    /** `day` is "YYYY-MM-DD". */
    day: (day: string, style: DayStyle) => {
      const date = new Date(`${day}T00:00:00Z`)
      return uzbek ? uzbekDay(date, style) : new Intl.DateTimeFormat(locale, { ...styles[style], timeZone: 'UTC' }).format(date)
    },
    list: (items: string[]) =>
      uzbek
        ? [items.slice(0, -1).join(', '), ...items.slice(-1)].filter(Boolean).join(' va ')
        : new Intl.ListFormat(locale).format(items),
  }
}

export const useFormat = () => formatFor(useLocale())
