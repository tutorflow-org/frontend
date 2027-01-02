import { useMemo, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { TimeGrid, type CalendarDrag } from './TimeGrid'
import { LessonRow, PlanOnDate } from './LessonRows'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import {
  cap,
  clock,
  day,
  monthStep,
  pretty,
  relativeDay,
  shift,
  intervalZone,
} from '../../shared/time'
import { Empty, Heading } from '../../ui/primitives'
import { DateField, DatePicker } from '../../ui/DateField'
import { Almanac } from '../../ui/fenloop/Marks'
import { groupLessons, lessonName, lessonTopic, hasOverlap } from '../../shared/calendar'
import { calendarPeriod, studentReadOptions, validDate } from '../connections/studentCalendar'
import type { CalendarLesson } from '../../api/client'

const views = { day: 'День', week: 'Неделя', month: 'Месяц', list: 'Список' }
type View = keyof typeof views
export function Schedule({
  filter,
  studentId,
  drag,
}: {
  filter?: ReactNode
  studentId?: string
  drag?: CalendarDrag
} = {}) {
  const [params, change] = useSearchParams()
  const { today, api, profile, zone, open } = useWorkspace()
  const readOnly = profile.role === 'student'
  const date = validDate(params.get('day'), today)
  const current = params.get('view') as View
  const mode: View = Object.hasOwn(views, current)
    ? current
    : matchMedia('(max-width: 760px)').matches
      ? 'list'
      : 'week'
  const monday = (d: string) => shift(d, 1 - day(d).dayOfWeek)
  const first =
    mode === 'month' ? monday(date.slice(0, 7) + '-01') : mode === 'week' ? monday(date) : date
  const count = mode === 'month' ? 42 : mode === 'day' ? 1 : 7
  const days = useMemo(
    () => Array.from({ length: count }, (_, i) => shift(first, i)),
    [count, first],
  )
  const period = useMemo(
    () => ({
      ...calendarPeriod(first, count, zone),
      ...(studentId && !readOnly ? { student_id: studentId } : {}),
    }),
    [first, count, zone, studentId, readOnly],
  )
  const {
    data: lessons,
    isLoadingError,
    refetch,
    isError,
  } = useQuery<CalendarLesson[]>({
    queryKey: ['workspace', readOnly ? 'student-schedule' : 'lessons', profile.id, period],
    queryFn: async ({ signal }) =>
      readOnly ? (await api.studentCalendar(period, signal)).lessons : api.lessons(signal, period),
    ...(readOnly && studentReadOptions),
  })
  const byDay = useMemo(
    () => groupLessons(lessons ?? [], days, zone, mode === 'week' || mode === 'day'),
    [days, lessons, zone, mode],
  )
  const rowsOn = (date: string) => byDay.get(date) ?? []
  const last = shift(first, 6)
  const range =
    mode === 'day'
      ? pretty(date, { day: 'numeric', month: 'long', year: 'numeric' })
      : mode === 'month'
        ? cap(pretty(date, { month: 'long', year: 'numeric' }))
        : pretty(first, first.slice(0, 7) === last.slice(0, 7) ? { day: 'numeric' } : undefined) +
          ' – ' +
          pretty(last, { day: 'numeric', month: 'long', year: 'numeric' })
  const go = (d: string, view = mode) =>
    change({ day: d, view, ...(studentId ? { pupil: studentId } : {}) }, { replace: true })
  const move = (n: number) =>
    go(mode === 'month' ? monthStep(date, n) : shift(date, n * (mode === 'day' ? 1 : 7)))
  const from = mode === 'month' ? date.slice(0, 7) + '-01' : first
  const zoneText = intervalZone(
    from,
    mode === 'month' ? monthStep(from, 1) : shift(first, count),
    zone,
  )
  return (
    <>
      <Heading
        title="Расписание"
        sub={'Местное время, ' + zoneText}
        action={
          readOnly ? (
            <div className="calendar-date">
              <DateField
                label="Дата календаря"
                hideLabel
                align="end"
                value={date}
                today={today}
                onChange={(value) => {
                  if (value) go(value)
                }}
              />
            </div>
          ) : (
            <>
              {filter}
              <button
                className="btn dark"
                onClick={() => open('new-lesson', { student: studentId })}
              >
                <Plus />
                Занятие
              </button>
            </>
          )
        }
      />
      <section className="card schedule" data-ui="calendar">
        <div className="cal-top">
          <div className="pager">
            <button className="icon-btn" aria-label="Назад по календарю" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <button className="icon-btn" aria-label="Вперёд по календарю" onClick={() => move(1)}>
              <ChevronRight />
            </button>
            {readOnly ? (
              <strong>{range.replace(' г.', '')}</strong>
            ) : (
              <DatePicker
                label={'Перейти к дате, ' + range}
                className="cal-jump"
                value={date}
                today={today}
                onChange={go}
              >
                <Almanac size={19} />
                <strong>{range.replace(' г.', '')}</strong>
              </DatePicker>
            )}
          </div>
          <button className="btn today" onClick={() => go(today)}>
            Сегодня
          </button>
          <div className="view-switch">
            {(Object.keys(views) as View[]).map((v) => (
              <button key={v} aria-pressed={mode === v} onClick={() => go(date, v)}>
                {views[v]}
              </button>
            ))}
          </div>
        </div>
        {isLoadingError || (readOnly && isError) ? (
          <div className="empty" role="alert">
            Не удалось загрузить расписание
            <button className="btn" onClick={() => void refetch()}>
              Повторить
            </button>
          </div>
        ) : !lessons ? (
          <div className="empty" role="status">
            Загружаем расписание…
          </div>
        ) : mode === 'list' ? (
          <div className="list-days">
            {days.map((d) =>
              rowsOn(d).length ? (
                <section key={d}>
                  <h3>
                    <PlanOnDate date={d} studentId={studentId}>
                      {relativeDay(d, today)}{' '}
                      <small>{pretty(d, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                    </PlanOnDate>
                  </h3>
                  {rowsOn(d).map((row) => (
                    <LessonRow key={row.id} row={row} />
                  ))}
                </section>
              ) : null,
            )}
            {!days.some((d) => rowsOn(d).length) && (
              <Empty
                title="На эти дни занятий нет"
                action={
                  !readOnly && (
                    <button
                      className="btn"
                      onClick={() => open('new-lesson', { student: studentId })}
                    >
                      Запланировать занятие
                    </button>
                  )
                }
              />
            )}
          </div>
        ) : mode === 'month' ? (
          <div className="month-grid">
            {days.slice(0, 7).map((d) => (
              <span key={d}>{cap(pretty(d, { weekday: 'short' }))}</span>
            ))}
            {days.map((d) => (
              <button
                key={d}
                data-day={d}
                onClick={() => go(d, 'day')}
                className={
                  (d.slice(0, 7) !== date.slice(0, 7) ? 'outside ' : '') +
                  (d === today ? 'selected' : '')
                }
              >
                <b>
                  <span aria-hidden="true">{day(d).day}</span>
                  <span className="sr-only">
                    {pretty(d, { day: 'numeric', month: 'long', year: 'numeric' })}
                  </span>
                </b>
                {rowsOn(d).length > 0 && (
                  <>
                    <small>
                      <span className="sr-only">Занятий </span>
                      {rowsOn(d).length}
                    </small>
                    {rowsOn(d)
                      .slice(0, 2)
                      .map((item) => (
                        <span key={item.id}>
                          {clock(item.starts_at, zone)} {lessonName(item)}
                          {lessonTopic(item) && ', ' + lessonTopic(item)}{' '}
                          {hasOverlap(item) && '(пересечение)'}
                        </span>
                      ))}
                  </>
                )}
              </button>
            ))}
          </div>
        ) : (
          <TimeGrid
            key={first + mode + (studentId ?? '')}
            studentId={studentId}
            drag={drag}
            days={days}
            byDay={byDay}
            go={(d) => go(d, 'day')}
          />
        )}
      </section>
    </>
  )
}
