import { day, pretty, shift } from '../../shared/time'

export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const dayNames = (days: number[]) => days.map((d) => weekdays[d - 1]).join(', ')
export const shortDate = (date: string) =>
  pretty(date, { day: 'numeric', month: 'short', year: 'numeric' }).replace(' г.', '')

export function weeklyRange(start: string, days: number[], until: string) {
  if (!start || !days.length) return null
  const from = day(start)
  const offsets = days.map((d) => (d - from.dayOfWeek + 7) % 7)
  const first = shift(start, Math.min(...offsets))
  if (!until) return { first, last: null, count: null }
  const span = from.until(day(until)).days
  const counts = offsets.map((offset) => Math.max(0, Math.floor((span - offset) / 7) + 1))
  const count = counts.reduce((total, n) => total + n, 0)
  if (!count) return null
  const end = Math.max(...offsets.map((offset, i) => offset + (counts[i]! - 1) * 7))
  return { first, last: shift(start, end), count }
}
