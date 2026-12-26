import { LessonRow, TaskRow } from './schedule/LessonRows'
import { groupLessons } from '../shared/calendar'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus, ArrowUpRight, ArrowRight, ArrowLeft, CheckCheck } from 'lucide-react'
import { useWorkspace } from '../shared/workspace'
import {
  attention,
  cap,
  clock,
  dateOf,
  pretty,
  relativeDay,
  isLive,
  sameDate,
  shift,
} from '../shared/time'
import { Empty, Heading } from '../ui/primitives'

export function Home() {
  const { today, lessons, zone, now, open, profile, students } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const tasks = attention(lessons, now)
  const days = useMemo(() => [today, shift(today, 1), shift(today, 2)], [today])
  const grouped = useMemo(() => groupLessons(lessons, days, zone, true), [lessons, days, zone])
  const daily = days.map((date) =>
    (grouped.get(date) ?? []).filter(
      (row) =>
        row.status !== 'cancelled' &&
        (sameDate(row, date, zone) || (date === today && isLive(row, now))),
    ),
  )
  const following = daily.every((rows) => rows.length === 0)
    ? lessons
        .filter((row) => row.status === 'planned' && dateOf(row.starts_at, zone) > shift(today, 2))
        .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0]
    : undefined
  const starts = daily.map((rows, index) =>
    rows.filter((row) => sameDate(row, days[index] ?? today, zone)),
  )
  const chosen = daily[offset] ?? []
  const hour = Number(clock(new Date(now).toISOString(), zone).slice(0, 2))
  const greeting =
    hour < 5 || hour >= 18 ? 'Добрый вечер' : hour < 12 ? 'Доброе утро' : 'Добрый день'
  const name = profile.name?.trim().split(' ')[0]
  const remaining = chosen.filter(
    (item) => item.status === 'planned' && Date.parse(item.ends_at) > now,
  )
  const leftToday = remaining.filter((row) => sameDate(row, today, zone)).length
  const first = Math.max(0, chosen.length - 5)
  const from = Math.min(first, remaining[0] ? chosen.indexOf(remaining[0]) : first)
  const shown = chosen.slice(from, from + 5)
  const to = '/schedule?day=' + (days[offset] ?? today)
  return (
    <>
      <Heading
        title={greeting + (name ? ', ' + name : '')}
        sub={cap(
          pretty(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        ).replace(' г.', '')}
        action={
          <button
            className="btn dark"
            data-ui="plan-lesson"
            onClick={() => (students.length ? open('new-lesson') : open('new-student'))}
          >
            <Plus />
            {students.length ? 'Занятие' : 'Ученик'}
          </button>
        }
      />
      <div className="dashboard">
        <section className="card agenda" data-ui="agenda">
          <div className="section-title">
            <h2>Занятия</h2>
            <Link className="link" to={to}>
              Расписание <ArrowUpRight />
            </Link>
          </div>
          <div className="day-picks" role="group" aria-label="Ближайшие дни">
            {days.map((date, i) => (
              <button key={date} aria-pressed={i === offset} onClick={() => setOffset(i)}>
                <span>
                  <strong data-short={cap(pretty(date, { weekday: 'short' }))}>
                    {i === 2 ? cap(pretty(date, { weekday: 'long' })) : relativeDay(date, today)}
                  </strong>
                  <small>{pretty(date)}</small>
                </span>
                <b>{starts[i]?.length ?? 0}</b>
              </button>
            ))}
          </div>
          {chosen.length ? (
            <>
              <div className="agenda-caption">
                <span>
                  {offset === 0
                    ? starts[0]?.length
                      ? 'Осталось ' + leftToday + ' из ' + starts[0].length
                      : 'Занятие со вчера'
                    : 'Всего занятий — ' + chosen.length}
                </span>
                {chosen.length > 5 && (
                  <Link className="link" to={to + '&view=day'}>
                    Весь день <ArrowRight />
                  </Link>
                )}
              </div>
              <div className="rows">
                {shown.map((row) => (
                  <LessonRow key={row.id} row={row} />
                ))}
              </div>
            </>
          ) : (
            <Empty
              title={students.length ? 'На этот день занятий нет' : 'Пока нет учеников'}
              action={
                <button
                  className="btn"
                  onClick={() =>
                    students.length
                      ? open('new-lesson', { date: days[offset] ?? today })
                      : open('new-student')
                  }
                >
                  <Plus />
                  {students.length ? 'Запланировать занятие' : 'Добавить ученика'}
                </button>
              }
            />
          )}
          {following && (
            <Link
              className="all-tasks"
              to={'/schedule?view=day&day=' + dateOf(following.starts_at, zone)}
            >
              Следующее занятие ·{' '}
              {pretty(dateOf(following.starts_at, zone), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
              , {clock(following.starts_at, zone)}
              <ArrowRight size={17} />
            </Link>
          )}
        </section>
        <section className="card attention" data-ui="attention">
          <div className="section-title">
            <h2>
              Требует внимания <b className="count">{tasks.length}</b>
            </h2>
          </div>
          {tasks.length ? (
            <>
              <div className="rows">
                {tasks.slice(0, 3).map((row) => (
                  <TaskRow key={row.id} row={row} />
                ))}
              </div>
              {tasks.length > 3 && (
                <Link className="all-tasks" to="/attention">
                  Показать все {tasks.length} <ArrowRight size={17} />
                </Link>
              )}
            </>
          ) : (
            <div className="empty">
              <CheckCheck size={26} />
              Все дела сделаны
            </div>
          )}
        </section>
      </div>
    </>
  )
}
export function Tasks() {
  const { now, lessons } = useWorkspace()
  const tasks = attention(lessons, now)
  return (
    <>
      <Link className="link" to="/cabinet">
        <ArrowLeft />
        На главную
      </Link>
      <Heading title="Требует внимания" />
      <section className="card narrow">
        {tasks.length ? (
          tasks.map((row) => <TaskRow key={row.id} row={row} />)
        ) : (
          <Empty title="Все дела сделаны" />
        )}
      </section>
    </>
  )
}
