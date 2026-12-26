import { Temporal } from '@js-temporal/polyfill'
import type { Lesson, CalendarLesson } from '../api/client'
export const day = (date: string) => Temporal.PlainDate.from(date)
export const dateOf = (instant: string, zone: string) =>
  Temporal.Instant.from(instant).toZonedDateTimeISO(zone).toPlainDate().toString()
export const clock = (instant: string, zone: string) =>
  Temporal.Instant.from(instant)
    .toZonedDateTimeISO(zone)
    .toPlainTime()
    .toString({ smallestUnit: 'minute' })
export const localStart = (date: string, time: string, zone: string) =>
  Temporal.PlainDateTime.from(date + 'T' + time)
    .toZonedDateTime(zone, { disambiguation: 'reject' })
    .toInstant()
    .toString()
export const minutes = (item: Pick<Lesson, 'starts_at' | 'ends_at'>) =>
  Math.round((Date.parse(item.ends_at) - Date.parse(item.starts_at)) / 60000)
export const pretty = (
  date: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
) => day(date).toLocaleString('ru-RU', opts)
export const cap = (s: string) => s.charAt(0).toLocaleUpperCase('ru') + s.slice(1)
export const shift = (date: string, n: number) => day(date).add({ days: n }).toString()
export const monthStep = (date: string, by: number) => day(date).add({ months: by }).toString()
export const money = (price: number) => price.toLocaleString('ru-RU') + ' ₽'
export const cost = (n: number | null) => (n === null ? '—' : n === 0 ? 'Бесплатно' : money(n))
export const relativeDay = (date: string, today: string) =>
  date === today
    ? 'Сегодня'
    : date === shift(today, 1)
      ? 'Завтра'
      : date === shift(today, -1)
        ? 'Вчера'
        : cap(pretty(date, { weekday: 'short', day: 'numeric', month: 'short' }))
export const isLive = (row: CalendarLesson, now: number) =>
  row.status === 'planned' && Date.parse(row.starts_at) <= now && now < Date.parse(row.ends_at)
export const sameDate = (row: CalendarLesson, date: string, zone: string) =>
  dateOf(row.starts_at, zone) === date
export const timezoneLabel = (instant: string, zone: string) =>
  'UTC' +
  Temporal.Instant.from(instant)
    .toZonedDateTimeISO(zone)
    .offset.replace(/:00$/, '')
    .replace(/^([+-])0/, '$1')
export function attention(lessons: Lesson[], now: number) {
  return lessons
    .filter(
      (row) =>
        (row.status === 'planned' && Date.parse(row.ends_at) <= now) ||
        (row.status === 'completed' && row.price > 0 && !row.paid_on),
    )
    .sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at))
}
export function lessonState(row: CalendarLesson, now: number) {
  if (row.status === 'completed') return 'Проведено'
  if (row.status === 'cancelled') return 'Отменено'
  if (isLive(row, now)) return 'Сейчас'
  if (Date.parse(row.ends_at) > now) return 'Запланировано'
  return 'tutor_name' in row ? 'Время прошло' : 'Без отметки'
}

export function intervalZone(start: string, end: string, zone: string) {
  const first = timezoneLabel(day(start).toZonedDateTime(zone).toInstant().toString(), zone)
  const last = timezoneLabel(
    day(end).toZonedDateTime(zone).toInstant().subtract({ milliseconds: 1 }).toString(),
    zone,
  )
  return first === last ? first : zone + ' · ' + first + ' → ' + last
}
export function lessonTime(row: Pick<Lesson, 'starts_at' | 'ends_at'>, zone: string) {
  const start = timezoneLabel(row.starts_at, zone)
  const end = timezoneLabel(row.ends_at, zone)
  const next = dateOf(row.starts_at, zone) !== dateOf(row.ends_at, zone) ? ' (+1 день)' : ''
  return (
    clock(row.starts_at, zone) +
    (start === end ? '–' : ' ' + start + ' – ') +
    clock(row.ends_at, zone) +
    ' ' +
    end +
    next
  )
}
