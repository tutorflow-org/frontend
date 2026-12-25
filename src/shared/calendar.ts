import type { Lesson } from '../api/client'
import { clock, dateOf } from './time'
export function minutesAt(instant: string, zone: string) {
  const [hour, minute] = clock(instant, zone).split(':').map(Number)
  return hour * 60 + minute
}
export function visibleOn(row: Lesson, date: string, zone: string) {
  return (
    dateOf(row.starts_at, zone) <= date &&
    dateOf(new Date(Date.parse(row.ends_at) - 1).toISOString(), zone) >= date
  )
}
export function arrange(rows: Lesson[], zone: string, date: string) {
  const result: { row: Lesson; start: number; end: number; lane: number; lanes: number }[] = []
  let ends: number[] = []
  let groupStart = 0
  function flush() {
    for (let n = groupStart; n < result.length; n++) result[n].lanes = ends.length
    groupStart = result.length
    ends = []
  }
  for (const row of rows) {
    const start = dateOf(row.starts_at, zone) === date ? minutesAt(row.starts_at, zone) : 0
    const end = dateOf(row.ends_at, zone) === date ? minutesAt(row.ends_at, zone) : 1440
    if (ends.every((value) => value <= start)) flush()
    let lane = ends.findIndex((value) => value <= start)
    if (lane === -1) lane = ends.length
    ends[lane] = end
    result.push({ row, start, end, lane, lanes: 1 })
  }
  flush()
  return result
}
