import type { CalendarLesson } from '../api/client'
import { clock, dateOf, day, shift, minutes } from './time'
export function minutesAt(instant: string, zone: string) {
  const value = clock(instant, zone)
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
}
export function groupLessons<T extends CalendarLesson>(
  lessons: T[],
  dates: string[],
  zone: string,
  includeCarry: boolean,
) {
  const groups = new Map<string, T[]>()
  const bounds = dates.map((date) => ({
    date,
    start: day(date).toZonedDateTime(zone).epochMilliseconds,
    rows: [] as T[],
  }))
  const last = dates.at(-1)
  if (!last) return groups
  const end = day(shift(last, 1)).toZonedDateTime(zone).epochMilliseconds
  for (const entry of bounds) groups.set(entry.date, entry.rows)
  const first = bounds[0]?.start ?? end
  for (const row of lessons) {
    const start = Date.parse(row.starts_at)
    if (start >= end || (!includeCarry && start < first)) continue
    const finish = Date.parse(row.ends_at)
    if (finish <= first) continue
    let low = 0,
      high = bounds.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if ((bounds[mid]?.start ?? end) <= start) low = mid + 1
      else high = mid
    }
    for (let i = Math.max(0, low - 1); i < bounds.length; i++) {
      const entry = bounds[i]
      if (!entry || entry.start >= finish) break
      entry.rows.push(row)
      if (!includeCarry) break
    }
  }
  return groups
}
export const hourHeight = 58
export const minHeight = 24
export function arrange<T extends CalendarLesson>(rows: T[], zone: string, date: string) {
  const result: { row: T; start: number; end: number; lane: number; lanes: number }[] = []
  let ends: number[] = []
  let groupStart = 0
  function flush() {
    for (const item of result.slice(groupStart)) item.lanes = ends.length
    groupStart = result.length
    ends = []
  }
  const items = rows
    .map((row) => {
      const sameDay = dateOf(row.starts_at, zone) === date
      const start = sameDay ? minutesAt(row.starts_at, zone) : 0
      const wallEnd = dateOf(row.ends_at, zone) === date ? minutesAt(row.ends_at, zone) : 1440
      const end = sameDay && wallEnd <= start ? Math.min(1440, start + minutes(row)) : wallEnd
      return { row, start: Math.min(start, 1440 - (minHeight * 60) / hourHeight), end }
    })
    .sort((a, b) => a.start - b.start)
  for (const { row, start, end } of items) {
    if (ends.every((value) => value <= start)) flush()
    let lane = ends.findIndex((value) => value <= start)
    if (lane === -1) lane = ends.length
    ends[lane] = Math.max(end, start + ((minHeight + 2) * 60) / hourHeight)
    result.push({ row, start, end, lane, lanes: 1 })
  }
  flush()
  return result
}

export function lessonTopic(row?: CalendarLesson, following = false) {
  if (following && row && 'series_topic' in row) return row.series_topic ?? ''
  if (following && row && 'seriesTopic' in row && typeof row.seriesTopic === 'string')
    return row.seriesTopic
  return row && 'topic' in row && typeof row.topic === 'string' ? row.topic : ''
}
export function lessonName(row: CalendarLesson) {
  return 'tutor_name' in row ? row.tutor_name : row.student_name
}

export function lessonTarget(row: CalendarLesson, zone: string) {
  return 'tutor_name' in row ? { id: row.id, date: dateOf(row.starts_at, zone) } : { id: row.id }
}

export function hasOverlap(row: CalendarLesson) {
  return 'overlaps' in row && row.overlaps
}
