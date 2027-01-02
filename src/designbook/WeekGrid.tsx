import type { CSSProperties } from 'react'
import { Check, X } from 'lucide-react'
import { Timepiece } from '../ui/fenloop/Marks'
import type { CalendarLesson } from '../api/client'
import { arrange, hasOverlap, lessonName, minutesAt } from '../shared/calendar'
import { cap, clock, day, isLive, lessonState, pretty } from '../shared/time'
import { dayLabel, now, span, today, zone } from './model'
import { useBook } from './state'
import { lessonCount } from './homeModel'

export type Days = Map<string, CalendarLesson[]>
const timeNow = new Date(now).toISOString()
const weekDay = (iso: string) => cap(pretty(iso, { weekday: 'short' }))
const hour = (value: number) => String(value).padStart(2, '0') + ':00'
const percent = (n: number) => n * 100 + '%'

function Appointment({
  entry,
  from,
  total,
}: {
  entry: ReturnType<typeof arrange>[number]
  from: number
  total: number
}) {
  const { show } = useBook()
  const { row, start, end, lane, lanes } = entry
  const label = lessonName(row)
  const overlap = hasOverlap(row)
  const short = clock(row.starts_at, zone)
  const time = span(row)
  const live = isLive(row, now)
  const state = lessonState(row, now)
  const status = overlap ? 'Пересечение' : state
  const caption = [label, time, status].join(', ')
  const kind = live
    ? 'live'
    : overlap
      ? 'overlap'
      : row.status !== 'planned'
        ? row.status
        : 'requires_mark' in row && row.requires_mark
          ? 'missing'
          : 'planned'
  const [first, last] = label.split(' ')
  const owner = 'student_id' in row ? row.student_id : row.tutor_id
  return (
    <button
      className="fc-event"
      data-ui="calendar-lesson"
      data-entity={row.id}
      data-kind={kind}
      data-short={end - start < 45}
      data-brief={end - start < 55}
      data-shade={Number(owner.slice(-2)) % 3}
      onClick={() => show({ kind: 'lesson', row })}
      aria-label={caption}
      title={caption}
      style={{
        top: percent((start - from) / total),
        height: percent((end - start) / total),
        left: percent(lane / lanes),
        width: percent(1 / lanes),
      }}
    >
      <span className="fc-event-label">
        <strong>
          {first}
          {last && <span className="fc-initial"> {last[0]}.</span>}
        </strong>
        <span className="fc-duration">
          <span>{short}</span>
          <span className="fc-end">{time.slice(short.length)}</span>
        </span>
        {kind === 'completed' && <Check className="fc-status" size={16} />}
        {kind === 'cancelled' && <X className="fc-status" size={16} />}
        {kind === 'missing' && <Timepiece className="fc-status" size={17} />}
      </span>
    </button>
  )
}
type WeekProps = { grouped: Days; date: string; pick: (iso: string) => void }
export function WeekStrip({ grouped, date, pick }: WeekProps) {
  return (
    <div className="fc-strip" aria-label="Дни недели">
      {Array.from(grouped, ([iso, items]) => (
        <button
          key={iso}
          data-today={iso === today}
          aria-pressed={iso === date}
          onClick={() => pick(iso)}
          aria-label={dayLabel(iso) + ', ' + lessonCount(items.length)}
        >
          <span>{weekDay(iso)}</span>
          <strong>{day(iso).day}</strong>
          <span>{items.length || '–'}</span>
        </button>
      ))}
    </div>
  )
}

export function WeekGrid({
  grouped,
  date,
  pick,
  add,
}: WeekProps & { add?: (date: string, time: string) => void }) {
  const columns = Array.from(grouped, ([iso, items]) => ({
    iso,
    entries: arrange(items, zone, iso),
  }))
  const entries = columns.flatMap((col) => col.entries)
  const widths = columns
    .map(({ entries }) =>
      entries.some((event) => event.lanes > 1) ? 'minmax(0,1.8fr)' : 'minmax(0,1fr)',
    )
    .join(' ')
  const first = Math.min(...entries.map((l) => Math.floor(l.start / 60)))
  const last = Math.max(...entries.map((l) => Math.ceil(l.end / 60)))
  const start = add ? Math.min(9, first) : Math.max(0, Math.min(13, first - 1))
  const finish = add ? Math.max(21, last) : Math.min(24, Math.max(19, last + 1))
  const hours = Array.from({ length: finish - start }, (_, i) => start + i)
  const from = start * 60
  const total = hours.length * 60
  const nowAt = minutesAt(timeNow, zone)
  const displayClock = grouped.has(today)
  return (
    <div
      className="fc-week"
      aria-label="Неделя по часам"
      style={{ '--fc-lanes': widths } as CSSProperties}
    >
      <div className="fc-head">
        <span>МСК</span>
        {columns.map(({ iso, entries }) => (
          <button
            key={iso}
            data-current={iso === today}
            data-picked={iso === date}
            title={'Открыть ' + dayLabel(iso).toLowerCase()}
            aria-label={dayLabel(iso) + ', ' + lessonCount(entries.length)}
            onClick={() => pick(iso)}
          >
            <span>{weekDay(iso)}</span>
            <strong>{day(iso).day}</strong>
          </button>
        ))}
      </div>
      <div className="fc-hours">
        <div className="fc-axis">
          {hours.map((h) => (
            <span key={h} data-covered={displayClock && Math.abs(h * 60 - nowAt) < 19}>
              {hour(h)}
            </span>
          ))}
          <span className="fc-closing">{hour(finish)}</span>
        </div>
        {columns.map(({ iso, entries }) => (
          <div
            className="fc-column"
            key={iso}
            data-current={iso === today}
            data-picked={iso === date}
          >
            {add &&
              hours.map((h) => (
                <div key={h} className="fc-hour">
                  {['00', '30'].map((m) => {
                    const time = hour(h).slice(0, 3) + m
                    return (
                      <button
                        key={time}
                        tabIndex={-1}
                        aria-label={'Добавить занятие, ' + pretty(iso) + ', ' + time}
                        onClick={() => add(iso, time)}
                      >
                        <span>+ {time}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
            {entries.map((entry) => (
              <Appointment key={entry.row.id} entry={entry} from={from} total={total} />
            ))}
          </div>
        ))}
        {displayClock && (
          <div className="fc-now" style={{ top: percent((nowAt - from) / total) }}>
            <span>{clock(timeNow, zone)}</span>
          </div>
        )}
      </div>
    </div>
  )
}
