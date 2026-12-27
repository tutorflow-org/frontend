import { useState, useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { CalendarLesson } from '../api/client'
import { lessonName, groupLessons, hasOverlap } from '../shared/calendar'
import { cap, clock, day, pretty, shift } from '../shared/time'
import { validDate } from '../features/connections/studentCalendar'
import { Action, EmptyState, Segments } from '../ui/fenloop/Controls'
import { Almanac } from '../ui/fenloop/Marks'
import { StudentPicker } from '../ui/fenloop/Picker'
import { useBook } from './state'
import { dayLabel, studentChoices, today, zone } from './model'
import { Guide, RoleSwitch, Title } from './common'
import { lessonCount } from './homeModel'
import { LessonList } from './Cabinets'
import { WeekGrid, WeekStrip, type Days } from './WeekGrid'
import art from './assets/reminder.webp'
import './calendar.css'

const views = [
  { id: 'day', label: 'День' },
  { id: 'week', label: 'Неделя' },
  { id: 'month', label: 'Месяц' },
  { id: 'list', label: 'Список' },
] as const

const compact = window.matchMedia('(max-width: 820px)')
function onResize(notify: () => void) {
  compact.addEventListener('change', notify)
  return () => compact.removeEventListener('change', notify)
}
function Month({
  grouped,
  date,
  pick,
}: {
  grouped: Days
  date: string
  pick: (iso: string) => void
}) {
  return (
    <div className="fc-month" aria-label="Дни месяца">
      {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
        <span key={d}>{d}</span>
      ))}
      {Array.from(grouped, ([iso, items], i) => (
        <button
          key={iso}
          type="button"
          className="bk-day fc-month-day"
          style={{ gridColumnStart: i === 0 ? day(iso).dayOfWeek : undefined }}
          data-current={iso === today}
          aria-pressed={iso === date}
          aria-label={dayLabel(iso) + ', ' + lessonCount(items.length)}
          onClick={() => pick(iso)}
        >
          <div className="fc-number">
            <b>{day(iso).day}</b>
            {items.length > 0 && <em>{items.length}</em>}
          </div>
          {items.slice(0, 2).map((row) => (
            <div className="fc-line" key={row.id} data-cancelled={row.status === 'cancelled'}>
              {clock(row.starts_at, zone)} {lessonName(row).split(' ')[0]}
            </div>
          ))}
          {items.length > 2 && <div className="fc-more">Ещё {items.length - 2}</div>}
        </button>
      ))}
    </div>
  )
}

export function Calendar({ initial, inside = false }: { initial?: string; inside?: boolean }) {
  const { plan, studentPlan, role, show } = useBook()
  const [selected, filter] = useState('')
  const [date, setDate] = useState(() => validDate(initial ?? null, today))
  const [view, setView] = useState<(typeof views)[number]['id']>(inside && initial ? 'day' : 'week')
  const small = useSyncExternalStore(onResize, () => compact.matches)
  const teacher = role === 'tutor'
  const current = day(date)
  const month = view === 'month'
  const start = month
    ? current.with({ day: 1 }).toString()
    : view === 'day'
      ? date
      : shift(date, 1 - current.dayOfWeek)
  const length = month ? current.daysInMonth : view === 'day' ? 1 : 7
  const dates = Array.from({ length }, (_, i) => shift(start, i))
  const grouped = groupLessons<CalendarLesson>(
    teacher ? plan.filter((r) => !selected || r.student_id === selected) : studentPlan,
    dates,
    zone,
    true,
  )
  const end = dates.at(-1)!
  const title = month
    ? cap(pretty(date, { month: 'long', year: 'numeric' }))
    : view === 'day'
      ? dayLabel(date)
      : day(start).month === day(end).month
        ? day(start).day + '–' + pretty(end)
        : pretty(start) + ' – ' + pretty(end)
  const step = (delta: number) =>
    setDate(month ? current.add({ months: delta }).toString() : shift(date, length * delta))
  const items = grouped.get(date) ?? []
  const active = new Set(
    Array.from(grouped.values())
      .flat()
      .filter((row) => row.status !== 'cancelled')
      .map((row) => row.id),
  )
  const openDay = (value: string) => {
    setDate(value)
    setView('day')
  }
  const notEmpty = dates.filter((iso) => grouped.get(iso)?.length)
  const conflict = dates.find((iso) => grouped.get(iso)?.some(hasOverlap))
  const add = (date?: string, time?: string) =>
    show({
      kind: 'plan',
      date,
      time,
      student: selected ? studentChoices.find((s) => s.id === selected)?.portrait : undefined,
    })

  return (
    <>
      {!inside && (
        <Title title="Расписание" sub="Один календарь и разные права на действия.">
          <RoleSwitch />
        </Title>
      )}
      <section className="fc-calendar bk-calendar">
        <div className="fc-top">
          {inside && (
            <h1 id="book-title" tabIndex={-1}>
              Расписание
            </h1>
          )}
          <Segments label="Период" value={view} choose={setView} options={views} />
          {teacher && (
            <Action onClick={() => add()} aria-label="Новое занятие">
              <Plus />
              <span>
                <span className="fc-wide">Новое </span>занятие
              </span>
            </Action>
          )}
        </div>
        <div className="fc-controls">
          <div className="fc-navigate">
            <button type="button" aria-label="Назад по календарю" onClick={() => step(-1)}>
              <ChevronLeft size={19} />
            </button>
            <div className="fc-period">
              <h2 aria-live="polite">{title}</h2>
              <Almanac size={19} />
              <input
                type="date"
                aria-label="Перейти к дате"
                min="2020-01-01"
                max="2099-12-31"
                value={date}
                onClick={(event) => event.currentTarget.showPicker?.()}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid) setDate(e.target.value)
                }}
              />
            </div>
            <button type="button" aria-label="Вперёд по календарю" onClick={() => step(1)}>
              <ChevronRight size={19} />
            </button>
            <button className="fc-reset" onClick={() => setDate(today)}>
              Сегодня
            </button>
          </div>
          <div className="fc-filter">
            {!teacher && view === 'week' && conflict && !small && (
              <button className="fc-conflict" onClick={() => openDay(conflict)}>
                Пересечение {pretty(conflict)} <ChevronRight size={16} />
              </button>
            )}
            <span aria-live="polite">{lessonCount(active.size)}</span>
            {teacher && (
              <StudentPicker
                options={studentChoices}
                value={selected}
                onChange={filter}
                inspect={(id) =>
                  show({ kind: 'student', index: studentChoices.findIndex((s) => s.id === id) })
                }
              />
            )}
          </div>
        </div>
        <div className="bk-card fc-paper">
          {view === 'week' && !teacher && !notEmpty.length ? (
            <EmptyState title="На этой неделе нет занятий" art={<img alt="" src={art} />} />
          ) : (
            view === 'week' &&
            (small ? (
              <WeekStrip grouped={grouped} date={date} pick={setDate} />
            ) : (
              <WeekGrid
                grouped={grouped}
                date={date}
                pick={openDay}
                add={teacher ? add : undefined}
              />
            ))
          )}
          {month && <Month grouped={grouped} date={date} pick={openDay} />}
          {view === 'list' && (
            <div className="fc-list">
              {notEmpty.map((iso) => (
                <div key={iso} className="fc-group">
                  <button type="button" onClick={() => openDay(iso)}>
                    {dayLabel(iso)} <ChevronRight size={16} />
                  </button>
                  <LessonList items={grouped.get(iso)!} />
                </div>
              ))}
              {!notEmpty.length && (
                <EmptyState title="На этой неделе нет занятий" art={<img alt="" src={art} />} />
              )}
            </div>
          )}
          {(view === 'day' || (view === 'week' && small && (teacher || !!notEmpty.length))) && (
            <div className="fc-list">
              <div className="fc-group">
                <div className="fc-day-title">
                  <h3>{view === 'day' ? 'Занятия' : dayLabel(date)}</h3>
                  <span>МСК (UTC+3)</span>
                </div>
                {items.length ? (
                  <LessonList items={items} />
                ) : (
                  <EmptyState title="На этот день занятий нет" art={<img alt="" src={art} />} />
                )}
                {teacher && (
                  <Action variant="quiet" onClick={() => add(date)}>
                    <Plus />
                    Добавить на {pretty(date)}
                  </Action>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
      {!inside && (
        <Guide title={teacher ? 'Планирование — BR-011, BR-015' : 'Только просмотр — BR-036'}>
          {teacher
            ? 'Выберите свободное время на неделе или нажмите «Новое занятие». В форме можно воспроизвести ответ сервера о пересечении и проверить, что введённые данные сохраняются.'
            : 'В четверг, 24 декабря, две встречи пересекаются. Обе видны с именами репетиторов. Отметка о совпадении занятий разных преподавателей доступна только ученику.'}
        </Guide>
      )}
    </>
  )
}
