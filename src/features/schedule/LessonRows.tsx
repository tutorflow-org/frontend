import type { ReactNode } from 'react'
import { lessonName, lessonTopic, lessonTarget, hasOverlap } from '../../shared/calendar'
import type { Lesson, CalendarLesson } from '../../api/client'
import { ChevronRight, Check, Clock3, Plus, WalletMinimal } from 'lucide-react'
import { clock, dateOf, isLive, lessonState, minutes, pretty, relativeDay } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { Avatar } from '../../ui/primitives'

export function PlanOnDate({
  date,
  studentId,
  children,
}: {
  date: string
  studentId?: string
  children: ReactNode
}) {
  const { open, profile, today } = useWorkspace()
  if (profile.role !== 'tutor') return children
  const label =
    'Добавить занятие, ' + pretty(date, { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <button
      type="button"
      className={date === today ? 'plan-on-date selected' : 'plan-on-date'}
      data-ui="plan-on-date"
      data-day={date}
      aria-label={label}
      title={label}
      onClick={() => open('new-lesson', { date, student: studentId })}
    >
      {children}
      <Plus size={18} />
    </button>
  )
}

export function LessonRow({ row, showDate = false }: { row: CalendarLesson; showDate?: boolean }) {
  const { zone, now, today, open } = useWorkspace()
  const state = lessonState(row, now)
  return (
    <button
      type="button"
      className={
        'lesson-row row ' +
        (isLive(row, now) ? 'live' : '') +
        (row.status === 'cancelled' ? ' cancelled' : '')
      }
      data-ui="lesson-row"
      data-entity={row.id}
      onClick={() => open('lesson', lessonTarget(row, zone))}
    >
      <span className="time">
        <strong>{clock(row.starts_at, zone)}</strong>
        <small>{clock(row.ends_at, zone)}</small>
      </span>
      <Avatar
        personId={'student_id' in row ? row.student_id : row.tutor_id}
        name={lessonName(row)}
      />
      <span className="row-label">
        <strong>{lessonName(row)}</strong>
        {lessonTopic(row) && <span className="lesson-topic">{lessonTopic(row)}</span>}
        <small>
          {showDate && relativeDay(dateOf(row.starts_at, zone), today) + ', '}
          {minutes(row)} мин
          {dateOf(row.starts_at, zone) !== dateOf(row.ends_at, zone) &&
            (dateOf(row.starts_at, zone) < today && isLive(row, now)
              ? ', со вчера'
              : ', до следующего дня')}
          {'series_id' in row && row.series_id ? ', каждую неделю' : ''}
        </small>
        {hasOverlap(row) && <small className="overlap-label">Пересечение</small>}
      </span>
      <span className={'status ' + row.status}>
        {isLive(row, now) ? <i /> : row.status === 'completed' ? <Check size={14} /> : null}
        {state}
      </span>
      <ChevronRight className="arrow" size={17} />
    </button>
  )
}
export function TaskRow({ row }: { row: Lesson }) {
  const { open, zone, today } = useWorkspace()
  const payment = row.status === 'completed'
  return (
    <button
      className="task row"
      data-ui="attention-row"
      data-entity={row.id}
      onClick={() => open('lesson', { id: row.id })}
    >
      <span className="task-icon">{payment ? <WalletMinimal /> : <Clock3 />}</span>
      <span className="row-label">
        <strong>{payment ? 'Отметить оплату' : 'Отметить проведение'}</strong>
        <span>{row.student_name}</span>
        <small>
          {relativeDay(dateOf(row.starts_at, zone), today)}, {clock(row.starts_at, zone)}–
          {clock(row.ends_at, zone)}
        </small>
      </span>
      <ChevronRight className="arrow" size={17} />
    </button>
  )
}
