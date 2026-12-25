import type { StudentCalendar } from '../../api/client'
import { day, shift } from '../../shared/time'

export function calendarPeriod(first: string, count: number, zone: string) {
  return {
    start: day(first).toZonedDateTime(zone).toInstant().toString(),
    end: day(shift(first, count)).toZonedDateTime(zone).toInstant().toString(),
  }
}

export function validDate(value: string | null, fallback: string) {
  try {
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? day(value).toString() : fallback
  } catch {
    return fallback
  }
}

export function nextLessons(calendar: StudentCalendar, now: number) {
  const available = calendar.lessons.filter(
    (row) => row.status === 'planned' && Date.parse(row.ends_at) > now,
  )
  const next = calendar.next_lesson
  if (
    next &&
    next.status === 'planned' &&
    Date.parse(next.ends_at) > now &&
    !available.some((row) => row.id === next.id)
  )
    available.push(next)
  return available.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
}

export const studentReadOptions = {
  refetchOnWindowFocus: 'always',
  refetchInterval: 30000,
  staleTime: 0,
  gcTime: 0,
} as const
