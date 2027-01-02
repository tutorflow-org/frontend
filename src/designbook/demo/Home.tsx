import { useLive } from '../../learning/context'
import { useActions, WorkAction, WorkState } from '../../learning/Actions'
import { DataState } from '../../ui/fenloop/DataState'
import { awaitingReview } from '../study'
import { formats } from './exam'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  ArrowLeft,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Check,
  Plus,
  ArrowRight,
} from 'lucide-react'
import type { Lesson, CalendarLesson } from '../../api/client'
import {
  clock,
  attention,
  day,
  pretty,
  cap,
  dateOf,
  minutes,
  relativeDay,
  shift,
  isLive,
  cost,
} from '../../shared/time'
import { lessonTopic, hasOverlap, lessonName, lessonTarget } from '../../shared/calendar'
import { useWorkspace } from '../../shared/workspace'
import {
  calendarPeriod,
  nextLessons,
  studentReadOptions,
} from '../../features/connections/studentCalendar'
import { useOutstanding } from '../../features/Finance'
import { Avatar } from '../../ui/primitives'
import { Purse, Timepiece, Folio } from '../../ui/fenloop/Marks'
import { daySize, lessonCount, lessonWord, nextAgendaDays } from '../homeModel'
import { InviteButton } from './Directory'
import { useBook } from '../state'
import { student, tutor } from './store'
import reader from '../assets/fennec-reader.webp'
import flight from '../assets/fennec-flight.webp'
import { weekdays } from '../../features/schedule/weekly'

function activity(date: string, role: string) {
  return '/' + role + '/schedule?day=' + date + '&view=day'
}
function Welcome() {
  const { profile, open, students: people } = useWorkspace()
  const name = profile.name?.trim().split(/\s+/)[0]
  const child = profile.role === 'student'
  return (
    <div className="v-welcome">
      <div className="v-greeting">
        <h1>
          {child ? 'Привет' : 'Добрый день'}
          {name ? (
            <>
              ,{' '}
              <span className="v-name">
                <em>
                  {name}!
                  <svg aria-hidden="true" viewBox="0 0 160 32" preserveAspectRatio="none">
                    <path
                      d="M4 5Q79 4 158 1L156 7L160 6L156 28Q87 26 1 31L3 25L0 25Z"
                      fill="currentColor"
                    />
                  </svg>
                </em>
              </span>
            </>
          ) : (
            '!'
          )}
        </h1>
      </div>
      {!child && (
        <div className="v-actions">
          <InviteButton label="Пригласить ученика" />
          <button
            className="btn dark"
            onClick={() => open(people.length ? 'new-lesson' : 'new-student')}
          >
            <Plus />
            {people.length ? 'Новое занятие' : 'Добавить ученика'}
          </button>
        </div>
      )}
    </div>
  )
}
function DayList({
  date,
  rows,
  expanded,
}: {
  date: string
  rows: CalendarLesson[]
  expanded: boolean
}) {
  const { today, zone, open, now } = useWorkspace()
  const [manual, toggle] = useState<boolean>()
  const visible = manual ?? expanded
  const [more, expand] = useState(false)
  const next = rows.findIndex((x) => Date.parse(x.ends_at) > now && x.status === 'planned')
  const first = more ? 0 : Math.min(Math.max(0, next), Math.max(0, rows.length - daySize))
  const count = rows.length
  const label =
    date === today
      ? 'Сегодня'
      : date === shift(today, 1)
        ? 'Завтра'
        : cap(pretty(date, { weekday: 'long' }))
  const one = rows[next]
  return (
    <section className="v-day">
      <button className="v-day-title" onClick={() => toggle(!visible)} aria-expanded={visible}>
        <span className="v-day-date">
          <strong>{label}</strong>
          <span>{pretty(date)}</span>
        </span>
        <span className="v-day-count">{lessonCount(count)}</span>
        <ChevronDown size={17} />
      </button>
      {visible && (
        <>
          {(more ? rows : rows.slice(first, first + daySize)).map((r) => {
            const live = isLive(r, now),
              done = r.status === 'completed',
              past = Date.parse(r.ends_at) <= now,
              soon = r === one && date === today && !past
            return (
              <button
                key={r.id}
                className={'v-slot' + (soon ? ' upcoming' : '') + (done ? ' finished' : '')}
                data-entity={r.id}
                data-ui="lesson-row"
                onClick={() => open('lesson', lessonTarget(r, zone))}
              >
                <span className="v-clock">
                  {clock(r.starts_at, zone)}
                  <small>{clock(r.ends_at, zone)}</small>
                </span>
                <span className="v-dot" aria-hidden="true">
                  {done && <Check size={12} />}
                </span>
                <Avatar
                  name={lessonName(r)}
                  personId={'student_id' in r ? r.student_id : r.tutor_id}
                />
                <span className="v-label">
                  <b>{lessonName(r)}</b>
                  <small>
                    {lessonTopic(r) || (
                      <>
                        {minutes(r)} мин{'series_id' in r && r.series_id ? ', еженедельно' : ''}
                      </>
                    )}
                  </small>
                </span>
                <span className="v-state">
                  {hasOverlap(r)
                    ? 'Пересечение'
                    : done
                      ? 'Проведено'
                      : live
                        ? 'Сейчас'
                        : past
                          ? 'Время прошло'
                          : soon
                            ? 'Ближайшее'
                            : null}
                </span>
                <ChevronRight size={18} />
              </button>
            )
          })}
          {count > daySize && (
            <button className="link" onClick={() => expand(!more)}>
              {more ? 'Свернуть' : 'Весь день (' + count + ')'}
            </button>
          )}
        </>
      )}
    </section>
  )
}
function Agenda({ rows }: { rows: CalendarLesson[] }) {
  const { today, profile, zone, open, students: people, now } = useWorkspace()
  const requested = useLocation().pathname.split('/')[3]
  const days = nextAgendaDays(rows, today, zone, now)
  const focus = days.find((d) => d.date === requested)
  const child = profile.role === 'student'
  return (
    <section className="card v-agenda" data-ui="agenda">
      <div className="v-heading">
        <h2>Ближайшие занятия</h2>
      </div>
      {days.length ? (
        days.map(({ date, rows }, i) => (
          <DayList
            date={date}
            rows={rows}
            key={date}
            expanded={focus ? focus.date === date : i === 0 || days[0]!.rows.length < 4}
          />
        ))
      ) : (
        <div className="empty">
          <img src={flight} alt="" />
          <strong>{child || people.length ? 'Нет ближайших занятий' : 'Пока нет учеников'}</strong>
          {!child && (
            <>
              <p>
                {people.length
                  ? 'Выберите время первого урока в календаре.'
                  : 'Для планирования достаточно имени. Аккаунт ученика можно подключить позднее.'}
              </p>
              <button
                className="btn"
                onClick={() => open(people.length ? 'new-lesson' : 'new-student')}
              >
                {people.length ? 'Запланировать занятие' : 'Добавить ученика'}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
function Week({ rows }: { rows: CalendarLesson[] }) {
  const { today, zone, profile, api } = useWorkspace()
  const live = useLive()
  const [offset, move] = useState(0)
  const first = shift(today, 1 - day(today).dayOfWeek + offset * 7),
    end = shift(first, 6)
  const period = calendarPeriod(first, 7, zone)
  const otherWeek = !!live && profile.role === 'tutor' && offset !== 0
  const week = useQuery({
    queryKey: ['workspace', 'lessons', profile.id, period],
    queryFn: ({ signal }) => api.lessons(signal, period),
    enabled: otherWeek,
  })
  const visible = otherWeek ? (week.data ?? []) : rows
  const days = weekdays.map((label, i) => {
    const date = shift(first, i)
    return {
      label,
      date,
      count: visible.filter((r) => r.status !== 'cancelled' && dateOf(r.starts_at, zone) === date)
        .length,
    }
  })
  const total = days.reduce((s, d) => s + d.count, 0),
    max = Math.max(1, ...days.map((d) => d.count))
  const sameMonth = first.slice(0, 7) === end.slice(0, 7)
  const interval = sameMonth
    ? Number(first.slice(-2)) + '–' + pretty(end)
    : pretty(first) + ' — ' + pretty(end)
  const loading = otherWeek && week.isPending
  const failed = otherWeek && week.isLoadingError
  return (
    <section className="card v-week" aria-label="Занятия по дням недели">
      <div className="v-week-summary">
        <div aria-live="polite">
          <div className="v-week-title">
            <h2>Неделя</h2>
            {!loading && !failed && <span className="v-week-total">{lessonCount(total)}</span>}
          </div>
          <div className="v-interval">{interval}</div>
        </div>
        <div className="v-pager">
          <button
            aria-label="Прошлая неделя"
            disabled={offset <= -4}
            onClick={() => move(offset - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Следующая неделя"
            disabled={offset >= 4}
            onClick={() => move(offset + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      {loading ? (
        <DataState kind="loading">Загружаем неделю…</DataState>
      ) : failed ? (
        <DataState kind="error" retry={() => void week.refetch()}>
          Не удалось загрузить неделю
        </DataState>
      ) : (
        <>
          {profile.role === 'tutor' && (
            <>
              <svg className="v-scribble" viewBox="0 0 220 145" aria-hidden="true">
                <path
                  d="M-5 128 C24 105 53 130 81 76 S 35 26 41 73 S140 116 222 38"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  strokeDasharray="5 6"
                  strokeLinecap="round"
                />
                <path
                  d="M112 20l-4 -14m-9 24L86 21m21 19-16 1"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <img src={reader} alt="" />
            </>
          )}
          <div className="v-graph">
            {days.map((d) => (
              <Link
                aria-label={pretty(d.date) + ', ' + lessonCount(d.count)}
                title={pretty(d.date) + ', ' + lessonCount(d.count)}
                key={d.date}
                to={activity(d.date, profile.role)}
                aria-current={d.date === today ? 'date' : undefined}
              >
                <b>{d.count}</b>
                <i style={{ height: Math.max(4, (d.count / max) * 64) }} />
                <span>{d.label}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      {offset !== 0 && (
        <button className="link v-week-reset" onClick={() => move(0)}>
          К текущей неделе
        </button>
      )}
    </section>
  )
}
function Tasks({ all = false }: { all?: boolean }) {
  const { lessons, now, today, zone, open, profile } = useWorkspace()
  const { reviewed, answers, study, show } = useBook()
  const papers = study.sheets.filter(
    (s) => (s.format === 'paper' && s.done && !s.checked) || awaitingReview(s).length > 0,
  )
  const tasks = useActions()
  const pending = tasks.live
    ? tasks.items.length
    : Number(profile.id === tutor && !reviewed) + papers.length
  const items = attention(lessons, now)
  const due = useOutstanding()
  const unmarked = items.filter((r) => r.status === 'planned')
  const unpaid = due.data?.count ?? items.length - unmarked.length
  const count = unmarked.length + unpaid + Number(pending)
  const limit = 3 - Number(!!pending) - Number(unpaid > 0)
  function item(r: Lesson) {
    const paid = r.status === 'completed'
    return (
      <button
        key={r.id}
        className="v-task"
        data-ui="attention-row"
        onClick={() => open('lesson', { id: r.id })}
      >
        {paid ? <Purse /> : <Timepiece />}
        <span>
          <b>{paid ? 'Отметить оплату' : 'Отметить проведение'}</b>
          <small>
            {r.student_name},{' '}
            {paid
              ? cost(r.price)
              : relativeDay(dateOf(r.starts_at, zone), today).toLowerCase() +
                ' в ' +
                clock(r.starts_at, zone)}
          </small>
        </span>
        <ChevronRight size={17} />
      </button>
    )
  }
  return (
    <section className="card v-tasks" data-ui="attention">
      {all && (
        <div className="v-heading">
          <h2>
            Все дела{' '}
            <span className="v-task-count" data-empty={!count}>
              {count}
            </span>
          </h2>
        </div>
      )}
      {!all && (
        <div className="v-heading">
          <h2>
            Требует внимания{' '}
            <span className="v-task-count" data-empty={!count}>
              {count}
            </span>
          </h2>
          <Link to="/tutor/attention" className="v-icon" aria-label="Все дела">
            <ArrowUpRight />
          </Link>
        </div>
      )}
      {(all ? items : unmarked.slice(0, limit)).map(item)}
      {(!all || unpaid > items.length - unmarked.length) && unpaid > 0 && (
        <Link className="v-task" data-ui="outstanding" to="/tutor/finance?tab=due">
          <Purse />
          <span>
            <b>{lessonWord(unpaid) === 'занятие' ? 'Ожидает оплаты' : 'Ожидают оплаты'}</b>
            <small>{due.data ? cost(due.data.total) : 'Открыть финансы'}</small>
          </span>
          <strong className="v-day-count">{lessonCount(unpaid)}</strong>
          <ChevronRight size={17} />
        </Link>
      )}
      {all && (
        <>
          {papers.map((p) => (
            <button
              type="button"
              className="v-task"
              key={p.id}
              onClick={() => show({ kind: 'quiz', id: p.id, inspect: true })}
            >
              <Folio />
              <span>
                <b>Проверить работу</b>
                <small>
                  {p.assignment?.name} — {p.title}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </>
      )}
      <WorkState tasks={tasks} />
      {tasks.live &&
        (all ? tasks.items : tasks.items.slice(0, 1)).map((row) => (
          <WorkAction key={row.id} row={row} more={all ? 0 : pending - 1} />
        ))}
      {!tasks.live && (all ? pending > papers.length : pending > 0) && (
        <Link className="v-task" to="/tutor/work/pending">
          <Folio />
          <span>
            <b>{!all && pending > 1 ? 'Проверить работы (' + pending + ')' : 'Проверить работу'}</b>
            <small>
              {!all && papers.length
                ? papers[0]?.assignment?.name + ' — ' + papers[0]?.title
                : 'Соня Ким' + (answers.reading ? ', сочинение' : '')}
            </small>
          </span>
          <ChevronRight size={17} />
        </Link>
      )}
      {!count && !tasks.waiting && !tasks.failed && !due.isError && !due.isPending && (
        <p className="v-free">
          <Check />
          Все дела сделаны
        </p>
      )}
      {due.isError && (
        <button className="link" onClick={() => void due.refetch()}>
          Повторить загрузку оплат
        </button>
      )}
      {!all && (unmarked.length > limit || pending > 1) && (
        <Link className="link" to="/tutor/attention">
          Все дела ({count}) <ArrowRight />
        </Link>
      )}
    </section>
  )
}
export function Attention() {
  return (
    <>
      <Link className="link" to="/tutor/home">
        <ArrowLeft />
        На главную
      </Link>
      <h1 className="page-heading">Требует внимания</h1>
      <Tasks all />
    </>
  )
}
function WorkPreview() {
  const tasks = useActions()
  return (
    <section className="card v-tasks" data-ui="study-tasks">
      <div className="v-heading">
        <h2>К выполнению</h2>
        <Link className="link" to="/student/tests">
          Тесты
        </Link>
      </div>
      <WorkState tasks={tasks} />
      {tasks.items.slice(0, 3).map((row) => (
        <WorkAction key={row.id} row={row} />
      ))}
      {!tasks.waiting && !tasks.failed && !tasks.items.length && (
        <p>Пока нет заданий к выполнению.</p>
      )}
      <Link className="link" to="/student/work">
        Все домашние работы <ArrowRight size={17} />
      </Link>
    </section>
  )
}
function Learner() {
  const live = useLive()
  const { today, now, zone, profile, api, open } = useWorkspace()
  const { study, layouts, show } = useBook()
  const period = calendarPeriod(shift(today, -35), 72, zone)
  const query = useQuery({
    queryKey: ['workspace', 'student-calendar', profile.id, period],
    queryFn: ({ signal }) => api.studentCalendar(period, signal),
    ...studentReadOptions,
  })
  if (query.isError)
    return (
      <div className="empty">
        Не удалось загрузить расписание.
        <button className="btn" onClick={() => void query.refetch()}>
          Повторить
        </button>
      </div>
    )
  if (!query.data) return <p role="status">Загружаем расписание…</p>
  const data = query.data
  const next = nextLessons(data, now)[0]
  const list =
    data.next_lesson && !data.lessons.some((r) => r.id === data.next_lesson!.id)
      ? [...data.lessons, data.next_lesson]
      : data.lessons
  return (
    <>
      <Welcome />
      <div className="v-grid" data-ui="student-home">
        <div className="v-stack">
          {next && (
            <button
              className="card v-next"
              onClick={() => open('lesson', lessonTarget(next, zone))}
            >
              <span>{isLive(next, now) ? 'Идёт занятие' : 'Следующее занятие'}</span>
              <h2>{next.tutor_name}</h2>
              {lessonTopic(next) && <span className="lesson-topic">{lessonTopic(next)}</span>}
              <strong>
                {relativeDay(dateOf(next.starts_at, zone), today)}, {clock(next.starts_at, zone)}–
                {clock(next.ends_at, zone)}
              </strong>
              <img alt="" src={flight} />
            </button>
          )}
          {!data.tutors.length ? (
            <section className="card v-tasks">
              <h2>Подключите репетитора</h2>
              <p>Откройте его ссылку и войдите в этот аккаунт. Здесь появятся ваши занятия.</p>
            </section>
          ) : (
            <Agenda rows={list} />
          )}
        </div>
        <div className="v-stack">
          {live ? (
            <WorkPreview />
          ) : (
            (profile.id === student || study.active.length > 0) && (
              <section className="card v-tasks">
                <div className="v-heading">
                  <h2>Домашняя работа</h2>
                  <Link className="v-icon" aria-label="Все задания" to="/student/work">
                    <ArrowUpRight />
                  </Link>
                </div>
                {study.active.slice(0, 3).map((sheet) => (
                  <button
                    onClick={() => show({ kind: 'quiz', id: sheet.id, inspect: false })}
                    className="v-task"
                    key={sheet.id}
                  >
                    <Folio />
                    <span>
                      <b>{sheet.title}</b>
                      <small>{formats[sheet.format ?? 'test']}</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
                {!study.active.length && <p>Все задания сданы</p>}
              </section>
            )
          )}
          <section className="card v-tasks">
            <div className="v-heading">
              <h2>Репетиторы</h2>
            </div>
            {data.tutors.length ? (
              data.tutors.map((t) => (
                <div className="v-task" key={t.id}>
                  <Avatar name={t.name} personId={t.id} />
                  <span>
                    <b>{t.name}</b>
                    <small>{t.archived ? 'Перерыв в занятиях' : 'Вы подключены'}</small>
                  </span>
                </div>
              ))
            ) : (
              <p>Нет подключённых репетиторов</p>
            )}
          </section>
          {layouts.student.chart && <Week rows={list} />}
        </div>
      </div>
    </>
  )
}
export function Home() {
  const { lessons, profile } = useWorkspace()
  const { layouts } = useBook()
  if (profile.role === 'student') return <Learner />
  const visible = lessons.filter((r) => !r.student_archived)
  return (
    <>
      <Welcome />
      <div className="v-grid">
        <Agenda rows={visible} />
        <div className="v-stack">
          {layouts.tutor.chart && <Week rows={visible} />}
          <Tasks />
        </div>
      </div>
    </>
  )
}
