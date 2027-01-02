import type { Lesson, LessonFilter } from '../api/client'
import { day, dateOf, shift } from '../shared/time'
import { calendarPeriod } from '../features/connections/studentCalendar'

export function lessonWindow(
  section: string | undefined,
  today: string,
  zone: string,
): LessonFilter | undefined {
  if (section === '/attention') return { scope: 'attention' }
  if (section === '/students') return { start: calendarPeriod(today, 1, zone).start }
  if (section !== '/') return undefined
  const first = shift(today, 1 - day(today).dayOfWeek)
  return { scope: 'overview', start: calendarPeriod(first, 7, zone).start }
}

// Rows are ordered by start. Finish both the displayed week and the second
// non-empty agenda day, even when the latter falls beyond a long break.
export function overviewComplete(rows: Lesson[], today: string, zone: string) {
  const last = rows.at(-1)
  if (!last) return false
  const through = dateOf(last.starts_at, zone)
  if (through <= shift(today, 7 - day(today).dayOfWeek)) return false
  let first: string | undefined
  for (const row of rows) {
    if (row.status === 'cancelled' || row.student_archived) continue
    const date = dateOf(row.starts_at, zone)
    if (date < today) continue
    if (date >= through) return false
    if (first && first !== date) return true
    first = date
  }
  return false
}
