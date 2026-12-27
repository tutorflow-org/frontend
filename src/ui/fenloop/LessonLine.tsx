import { Check, ChevronRight, CircleAlert, X } from 'lucide-react'
import type { CalendarLesson } from '../../api/client'
import { hasOverlap, lessonName } from '../../shared/calendar'
import { clock, dateOf, isLive, lessonState, minutes, pretty } from '../../shared/time'
import { Face, Tag, type Tone } from './Controls'
export function LessonBadge({ lesson, now }: { lesson: CalendarLesson; now: number }) {
  const live = isLive(lesson, now)
  const done = lesson.status === 'completed'
  const cancelled = lesson.status === 'cancelled'
  const missed = !live && !done && !cancelled && Date.parse(lesson.ends_at) <= now
  const tone: Tone = live ? 'mint' : missed ? 'peach' : done || cancelled ? 'neutral' : 'blue'
  return (
    <Tag tone={tone}>
      {live ? (
        <i className="fl-dot" />
      ) : done ? (
        <Check />
      ) : cancelled ? (
        <X />
      ) : missed ? (
        <CircleAlert />
      ) : null}
      {lessonState(lesson, now)}
    </Tag>
  )
}
type Props<L extends CalendarLesson> = {
  lesson: L
  zone: string
  now: number
  onOpen: (lesson: L) => void
  showDay?: boolean
  portrait?: number
}
export function LessonLine<L extends CalendarLesson>({
  lesson,
  zone,
  now,
  onOpen,
  showDay = false,
  portrait,
}: Props<L>) {
  const start = dateOf(lesson.starts_at, zone)
  const nextDay = dateOf(lesson.ends_at, zone) !== start
  const name = lessonName(lesson)
  return (
    <button
      type="button"
      className="fl-lesson"
      data-ui="lesson-row"
      data-entity={lesson.id}
      data-live={isLive(lesson, now)}
      data-cancelled={lesson.status === 'cancelled'}
      onClick={() => onOpen(lesson)}
    >
      <span className="fl-hour">
        <strong>{clock(lesson.starts_at, zone)}</strong>
        <small>{clock(lesson.ends_at, zone)}</small>
      </span>
      <Face name={name} portrait={portrait} />
      <span className="fl-person">
        <strong>{name}</strong>
        <small>
          {showDay && pretty(start, { day: 'numeric', month: 'long' }) + ', '}
          {minutes(lesson)} мин{nextDay ? ', до следующего дня' : ''}
          {'series_id' in lesson && lesson.series_id
            ? lesson.is_exception
              ? ', перенесено'
              : ', каждую неделю'
            : ''}
        </small>
        {hasOverlap(lesson) && <small className="fl-conflict">Пересечение</small>}
      </span>
      <LessonBadge lesson={lesson} now={now} />
      <ChevronRight className="fl-next" size={17} aria-hidden />
    </button>
  )
}
