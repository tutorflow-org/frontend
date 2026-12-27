import type { CalendarLesson, Lesson } from '../api/client'
import { day, dateOf, isLive, localStart, shift } from '../shared/time'
import { today, zone } from './model'

const forms = new Intl.PluralRules('ru')
export function plural(n: number, one: string, few: string, many: string) {
  const form = forms.select(n)
  return form === 'one' ? one : form === 'few' ? few : many
}
export function lessonWord(n: number) {
  return plural(n, 'занятие', 'занятия', 'занятий')
}
export function lessonCount(n: number) {
  return n + ' ' + lessonWord(n)
}

export const daySize = 5

// Keep today's full timeline, including a lesson that began before midnight.
export function nextAgendaDays(rows: CalendarLesson[], today: string, zone: string, now: number) {
  const days = new Map<string, CalendarLesson[]>()
  for (const row of rows) {
    if (row.status === 'cancelled' || ('student_archived' in row && row.student_archived)) continue
    const date = isLive(row, now) ? today : dateOf(row.starts_at, zone)
    if (date < today) continue
    const items = days.get(date) ?? []
    items.push(row)
    days.set(date, items)
  }
  return [...days.keys()]
    .sort()
    .slice(0, 2)
    .map((date) => ({
      date,
      rows: days.get(date)!.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    }))
}

// Source rows already respect the viewer's access. A lesson belongs to its local start date.
export function overviewDays(rows: CalendarLesson[], date: string, zone: string, now: number) {
  const visible = rows
    .filter(
      (row) => row.status !== 'cancelled' && !('student_archived' in row && row.student_archived),
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const buckets = new Map<string, CalendarLesson[]>()
  for (const row of visible) {
    const start = dateOf(row.starts_at, zone)
    const group = buckets.get(start) ?? []
    group.push(row)
    buckets.set(start, group)
  }
  const horizon = shift(date, 2)
  const plans = Array.from({ length: 3 }, (_, i) => {
    const key = shift(date, i)
    const starts = buckets.get(key) ?? []
    const open = starts.filter((row) => row.status === 'planned' && Date.parse(row.ends_at) > now)
    const carry =
      i === 0 ? visible.filter((row) => isLive(row, now) && dateOf(row.starts_at, zone) < date) : []
    const items = carry.concat(starts)
    const first = items.findIndex(
      (row) => row.status === 'planned' && Date.parse(row.ends_at) > now,
    )
    return {
      date: key,
      count: starts.length,
      remaining: open.length,
      items,
      // Keep older lessons one page back in a long list, so the active one comes first.
      initial: items.length <= daySize ? 0 : first < 0 ? items.length - daySize : first,
    }
  })
  const later = visible.find(
    (row) => row.status === 'planned' && dateOf(row.starts_at, zone) > horizon,
  )
  return { plans, later, buckets }
}

export type AgendaDay = ReturnType<typeof overviewDays>['plans'][number]

export function weekCounts(buckets: Map<string, CalendarLesson[]>, date: string, offset: number) {
  const monday = shift(date, 1 - day(date).dayOfWeek + offset * 7)
  const week = Array.from({ length: 7 }, (_, i) => {
    const key = shift(monday, i)
    return { date: key, count: buckets.get(key)?.length ?? 0 }
  })
  return {
    week,
    peak: Math.max(1, ...week.map((d) => d.count)),
    total: week.reduce((n, d) => n + d.count, 0),
  }
}

// The essay has a synthetic submission time until the assignments service is available.
const essaySubmitted = Date.parse(localStart(shift(today, -1), '15:00', zone))
export function outstanding(plan: Lesson[], reviewed: boolean) {
  const items: { time: number; row: Lesson | null }[] = plan
    .filter((row) => !row.student_archived && row.requires_mark && row.status === 'planned')
    .map((row) => ({ row, time: Date.parse(row.ends_at) }))
  if (!reviewed) items.push({ time: essaySubmitted, row: null })
  return items.sort((a, b) => b.time - a.time)
}

export const initialLayout = {
  metrics: true,
  chart: true,
  payments: false,
  weekOffset: 0,
  expanded: {} as Record<string, boolean>,
  page: {} as Record<string, number>,
}

export function shownDates(plans: AgendaDay[]) {
  let room = 6
  return plans.map((p, i) => {
    const size = Math.min(daySize, p.items.length)
    const display = i === 0 || (size > 0 && (room === 6 || (i === 1 && size <= room)))
    if (display) room -= size
    return display
  })
}

export function dayPage(info: AgendaDay, page: number) {
  const { items, initial } = info
  const min = -Math.ceil(initial / daySize)
  const max = Math.max(0, Math.ceil((items.length - initial) / daySize) - 1)
  const index = Math.min(max, Math.max(min, page))
  const start = initial + index * daySize
  return {
    from: Math.max(0, start),
    until: Math.min(start + daySize, items.length),
    index,
    min,
    max,
  }
}
