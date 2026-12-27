import type { Lesson, Models } from '../../api/client'
import { clock, minutes } from '../../shared/time'

export function lessonPatch(
  initial: Lesson,
  values: { starts_at: string; duration: number; price: number; topic?: string },
  scope: 'one' | 'following',
  confirmations: Models['Confirmation'][],
  weekly?: Models['WeeklyInput'],
): Models['LessonUpdate'] | null {
  const patch: Partial<Models['LessonUpdate']> = { scope, confirmed_overlaps: confirmations }
  const series = scope === 'following' && !!initial.series_id
  if (
    values.topic !== undefined &&
    values.topic !== ((series ? initial.series_topic : initial.topic) ?? '')
  )
    patch.topic = values.topic
  const previousTime = series && initial.series_start_time
  const sameStart =
    previousTime && initial.series_timezone
      ? previousTime === clock(values.starts_at, initial.series_timezone)
      : Date.parse(initial.starts_at) === Date.parse(values.starts_at)
  if (!sameStart) patch.starts_at = values.starts_at
  if (
    (series ? (initial.series_duration ?? minutes(initial)) : minutes(initial)) !== values.duration
  )
    patch.duration = values.duration
  if ((series ? (initial.series_price ?? initial.price) : initial.price) !== values.price)
    patch.price = values.price
  if (
    series &&
    weekly &&
    (weekly.until !== initial.series_until || String(weekly.days) !== String(initial.series_days))
  )
    patch.weekly = weekly
  return hasEdits(patch) ? patch : null
}

function hasEdits(patch: Partial<Models['LessonUpdate']>): patch is Models['LessonUpdate'] {
  return (
    patch.scope !== undefined &&
    (patch.starts_at !== undefined ||
      patch.duration !== undefined ||
      patch.price !== undefined ||
      patch.topic !== undefined ||
      patch.weekly !== undefined)
  )
}
