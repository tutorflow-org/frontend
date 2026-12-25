import { useMemo, useState, type KeyboardEvent } from 'react'
import { Repeat2 } from 'lucide-react'
import type { CalendarLesson } from '../../api/client'
import {
  arrange,
  hourHeight,
  minutesAt,
  minHeight,
  lessonName,
  lessonTarget,
  hasOverlap,
} from '../../shared/calendar'
import {
  cap,
  day,
  clock,
  isLive,
  lessonTime,
  lessonState,
  pretty,
  sameDate,
  timezoneLabel,
} from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'

function hourAt(button: HTMLButtonElement, y: number) {
  return Math.max(
    0,
    Math.min(23, Math.floor((y - button.getBoundingClientRect().top) / hourHeight)),
  )
}
function time(hour: number) {
  return String(hour).padStart(2, '0') + ':00'
}
export function TimeGrid({
  days,
  byDay,
  go,
}: {
  days: string[]
  byDay: Map<string, CalendarLesson[]>
  go: (date: string) => void
}) {
  const { now, today, zone, open, profile } = useWorkspace()
  const current = minutesAt(new Date(now).toISOString(), zone)
  const [picked, pick] = useState({ date: days[0], hour: 9 })
  const placed = useMemo(
    () => days.map((d) => arrange(byDay.get(d) ?? [], zone, d)),
    [days, byDay, zone],
  )
  const earliest = Math.min(9 * 60, ...placed.flat().map((item) => item.start))
  function navigate(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next = {
      ArrowUp: [i, picked.hour - 1],
      ArrowDown: [i, picked.hour + 1],
      ArrowLeft: [i - 1, picked.hour],
      ArrowRight: [i + 1, picked.hour],
      Home: [i, 0],
      End: [i, 23],
    } as const
    if (!Object.hasOwn(next, e.key)) return
    e.preventDefault()
    const [index, value] = next[e.key as keyof typeof next]
    const date = days[index]
    if (!date) return
    const hour = Math.max(0, Math.min(23, value))
    pick({ date, hour })
    const scroll = e.currentTarget.closest('.time-scroll')
    const button = scroll?.querySelectorAll<HTMLButtonElement>('.slot')[index]
    if (scroll && button) {
      button.focus({ preventScroll: true })
      const box = scroll.getBoundingClientRect(),
        cell = button.getBoundingClientRect()
      const top = cell.top + hour * hourHeight
      const heading = scroll.querySelector('.week-heading')?.clientHeight ?? 0
      if (top < box.top + heading) scroll.scrollTop += top - box.top - heading
      else if (top + hourHeight > box.bottom) scroll.scrollTop += top + hourHeight - box.bottom
      if (cell.left < box.left) scroll.scrollLeft += cell.left - box.left
      else if (cell.right > box.right) scroll.scrollLeft += cell.right - box.right
    }
  }
  const cols = '58px repeat(' + days.length + ', minmax(0,1fr))'
  return (
    <div
      className="time-scroll"

      ref={(el) => {
        if (el && !el.dataset.ready) {
          el.scrollTop = Math.max(0, Math.floor(earliest / 60) - 1) * hourHeight
          el.dataset.ready = 'true'
        }
      }}
    >
      <div className="timeline">
        <div className="week-heading" style={{ gridTemplateColumns: cols }}>
          <span />
          {days.map((d) => (
            <button
              key={d}
              aria-label={pretty(d, {
                weekday: 'short',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              className={d === today ? 'selected' : ''}
              onClick={() => go(d)}
            >
              {cap(pretty(d, { weekday: 'short' }))} <b>{day(d).day}</b>
            </button>
          ))}
        </div>
        <div className="week-body" style={{ gridTemplateColumns: cols }}>
          <div className="hours">
            {Array.from({ length: 24 }, (_, i) => time(i)).map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>
          {days.map((d, i) => (
            <div className="week-col" key={d}>
              {profile.role === 'tutor' && (
                <button
                  className="slot"
                  tabIndex={picked.date === d ? 0 : -1}
                  aria-label={
                    'Добавить занятие, ' +
                    pretty(d) +
                    ', ' +
                    time(picked.hour) +
                    '. Выберите день и час стрелками'
                  }
                  onKeyDown={(e) => navigate(e, i)}
                  onPointerMove={(e) =>
                    e.currentTarget.style.setProperty(
                      '--hover-top',
                      hourAt(e.currentTarget, e.clientY) * hourHeight + 'px',
                    )
                  }
                  onClick={(e) =>
                    open('new-lesson', {
                      date: d,
                      start: time(
                        e.detail === 0 ? picked.hour : hourAt(e.currentTarget, e.clientY),
                      ),
                    })
                  }
                >
                  <span style={{ top: picked.hour * hourHeight }} />
                </button>
              )}
              {placed[i]?.map(({ row, start, end, lane, lanes }) => (
                <button
                  key={row.id}
                  onClick={() => open('lesson', lessonTarget(row, zone))}
                  data-ui="calendar-lesson"
                  data-entity={row.id}
                  title={
                    (hasOverlap(row) ? 'Пересечение · ' : '') +
                    lessonName(row) +
                    ' · ' +
                    lessonTime(row, zone) +
                    ' · ' +
                    lessonState(row, now)
                  }
                  className={'event ' + row.status + (isLive(row, now) ? ' current' : '')}
                  style={{
                    top: (start * hourHeight) / 60,
                    height: Math.max(minHeight, ((end - start) * hourHeight) / 60 - 2),
                    left: 'calc(' + (lane * 100) / lanes + '% + 2px)',
                    width: 'calc(' + 100 / lanes + '% - 4px)',
                  }}
                >
                  <span>
                    {sameDate(row, d, zone) ? clock(row.starts_at, zone) : 'с 00:00'}
                    {timezoneLabel(row.starts_at, zone) !== timezoneLabel(row.ends_at, zone) &&
                      ' ' + timezoneLabel(row.starts_at, zone)}
                    {'series_id' in row && row.series_id && <Repeat2 size={12} />}
                  </span>
                  <strong>{lessonName(row)}</strong>
                  {hasOverlap(row) && <span className="overlap-label">Пересечение</span>}
                  <span className="sr-only">
                    {pretty(d)} · {lessonTime(row, zone)} · {lessonState(row, now)}
                  </span>
                </button>
              ))}
              {today === d && (
                <i className="time-rule" style={{ top: (current * hourHeight) / 60 }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
