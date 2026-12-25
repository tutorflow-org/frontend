import type { Lesson } from '../../api/client'
import { LessonRow } from './LessonRows'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Repeat2 } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import {
  cap,
  clock,
  day,
  monthStep,
  pretty,
  relativeDay,
  sameDate,
  shift,
  timezoneLabel,
  lessonState,
  isLive,
} from '../../shared/time'
import { Empty, Heading } from '../../ui/primitives'
import { arrange, minutesAt, visibleOn } from '../../shared/calendar'

const views = { day: 'День', week: 'Неделя', month: 'Месяц', list: 'Список' }
type View = keyof typeof views
function validDate(value: string | null, today: string) {
  try {
    return value ? day(value).toString() : today
  } catch {
    return today
  }
}
export function Schedule() {
  const [params, change] = useSearchParams()
  const { today, lessons, zone, now, open } = useWorkspace()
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
  const days = Array.from({ length: mode === 'month' ? 42 : mode === 'day' ? 1 : 7 }, (_, i) =>
    shift(first, i),
  )
  const byDay = days.map((d) =>
    lessons.filter((item) =>
      mode === 'week' || mode === 'day' ? visibleOn(item, d, zone) : sameDate(item, d, zone),
    ),
  )
  const range =
    mode === 'day'
      ? pretty(date, { day: 'numeric', month: 'long', year: 'numeric' })
      : mode === 'month'
        ? cap(pretty(date, { month: 'long', year: 'numeric' }))
        : pretty(
            first,
            first.slice(0, 7) === days[6].slice(0, 7) ? { day: 'numeric' } : undefined,
          ) +
          ' – ' +
          pretty(days[6], { day: 'numeric', month: 'long', year: 'numeric' })
  const go = (d: string, view = mode) => change({ day: d, view }, { replace: true })
  const move = (n: number) =>
    go(mode === 'month' ? monthStep(date, n) : shift(date, n * (mode === 'day' ? 1 : 7)))
  const zoneText = timezoneLabel(new Date(now).toISOString(), zone)
  return (
    <>
      <Heading
        title="Расписание"
        sub={'Местное время · ' + zoneText}
        action={
          <button className="btn dark" onClick={() => open('new-lesson')}>
            <Plus />
            Занятие
          </button>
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
            <strong>{range.replace(' г.', '')}</strong>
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
        {mode === 'list' ? (
          <div className="list-days">
            {days.map((d, i) =>
              byDay[i].length ? (
                <section key={d}>
                  <h3>
                    {relativeDay(d, today)}{' '}
                    <small>{pretty(d, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                  </h3>
                  {byDay[i].map((row) => (
                    <LessonRow key={row.id} row={row} />
                  ))}
                </section>
              ) : null,
            )}
            {!byDay.some((rows) => rows.length) && (
              <Empty
                title="На эти дни занятий нет"
                action={
                  <button className="btn" onClick={() => open('new-lesson')}>
                    Запланировать занятие
                  </button>
                }
              />
            )}
          </div>
        ) : mode === 'month' ? (
          <div className="month-grid">
            {days.slice(0, 7).map((d) => (
              <span key={d}>{cap(pretty(d, { weekday: 'short' }))}</span>
            ))}
            {days.map((d, i) => (
              <button
                key={d}
                onClick={() => go(d, 'day')}
                className={
                  (d.slice(0, 7) !== date.slice(0, 7) ? 'outside ' : '') +
                  (d === today ? 'selected' : '')
                }
              >
                <b>{day(d).day}</b>
                {byDay[i].length > 0 && (
                  <>
                    <small>{byDay[i].length}</small>
                    {byDay[i].slice(0, 2).map((item) => (
                      <span key={item.id}>
                        {clock(item.starts_at, zone)} {item.student_name}
                      </span>
                    ))}
                  </>
                )}
              </button>
            ))}
          </div>
        ) : (
          <TimeGrid days={days} byDay={byDay} go={(d) => go(d, 'day')} />
        )}
      </section>
    </>
  )
}

function TimeGrid({
  days,
  byDay,
  go,
}: {
  days: string[]
  byDay: Lesson[][]
  go: (date: string) => void
}) {
  const { now, today, zone, open } = useWorkspace()
  const current = minutesAt(new Date(now).toISOString(), zone)
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0') + ':00')
  const earliest = Math.min(9 * 60, ...byDay.flat().map((item) => minutesAt(item.starts_at, zone)))
  const cols = '58px repeat(' + days.length + ', minmax(0,1fr))'
  return (
    <div
      className="time-scroll"
      key={days[0] + days.length}
      ref={(el) => {
        if (el && !el.dataset.ready) {
          el.scrollTop = Math.max(0, Math.floor(earliest / 60) - 1) * 58
          el.dataset.ready = 'true'
        }
      }}
    >
      <div className="timeline">
        <div className="week-heading" style={{ gridTemplateColumns: cols }}>
          <span />
          {days.map((d) => (
            <button key={d} className={d === today ? 'selected' : ''} onClick={() => go(d)}>
              {cap(pretty(d, { weekday: 'short' }))} <b>{day(d).day}</b>
            </button>
          ))}
        </div>
        <div className="week-body" style={{ gridTemplateColumns: cols }}>
          <div className="hours">
            {hours.map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>
          {days.map((d, i) => (
            <div className="week-col" key={d}>
              {hours.map((hour) => (
                <button
                  key={hour}
                  className="slot"
                  aria-label={'Добавить занятие, ' + pretty(d) + ', ' + hour}
                  onClick={() => open('new-lesson', { date: d, start: hour })}
                />
              ))}
              {arrange(byDay[i], zone, d).map(({ row, start, end, lane, lanes }) => (
                <button
                  key={row.id}
                  onClick={() => open('lesson', { id: row.id })}
                  title={row.student_name + ' · ' + lessonState(row, now)}
                  className={'event ' + row.status + (isLive(row, now) ? ' current' : '')}
                  style={{
                    top: (start * 58) / 60,
                    height: Math.max(19, ((end - start) * 58) / 60 - 2),
                    left: 'calc(' + (lane * 100) / lanes + '% + 2px)',
                    width: 'calc(' + 100 / lanes + '% - 4px)',
                  }}
                >
                  <span>
                    {sameDate(row, d, zone) ? clock(row.starts_at, zone) : 'с 00:00'}
                    {row.series_id && <Repeat2 size={12} />}
                  </span>
                  <strong>{row.student_name}</strong>
                </button>
              ))}
              {today === d && <i className="time-rule" style={{ top: (current * 58) / 60 }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
