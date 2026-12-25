import type { Lesson, Models } from '../../api/client'
import { minutes } from '../../shared/time'

export function lessonPatch(
  initial: Lesson,
  values: { starts_at: string; duration: number; price: number },
  scope: 'one' | 'following',
  confirmations: Models['Confirmation'][],
): Models['LessonUpdate'] | null {
  const patch: Partial<Models['LessonUpdate']> = { scope, confirmed_overlaps: confirmations }
  if (Date.parse(initial.starts_at) !== Date.parse(values.starts_at))
    patch.starts_at = values.starts_at
  if (minutes(initial) !== values.duration) patch.duration = values.duration
  if (initial.price !== values.price) patch.price = values.price
  return hasEdits(patch) ? patch : null
}

function hasEdits(patch: Partial<Models['LessonUpdate']>): patch is Models['LessonUpdate'] {
  return (
    patch.scope !== undefined &&
    (patch.starts_at !== undefined || patch.duration !== undefined || patch.price !== undefined)
  )
}
