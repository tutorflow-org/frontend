import { useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { Almanac as CalendarDays, Timepiece as Clock3 } from '../ui/fenloop/Marks'
import type { Lesson } from '../api/client'
import { TimeField, validTime } from '../ui/TimeField'
import { clock, localStart, minutes } from '../shared/time'
import { Action, DialogPanel, Field } from '../ui/fenloop/Controls'
import { dayLabel, lessonDate, span, zone, now } from './model'
import { useBook } from './state'

export function Move({ row }: { row: Lesson }) {
  const { show, setPlan, notify, plan } = useBook()
  const [date, update] = useState(lessonDate(row))
  const [time, start] = useState(clock(row.starts_at, zone))
  const [duration, change] = useState(String(minutes(row)))
  const [confirm, warn] = useState(false)
  const [discard, ask] = useState(false)
  const dirty =
    date !== lessonDate(row) ||
    time !== clock(row.starts_at, zone) ||
    Number(duration) !== minutes(row)
  const valid =
    date.length === 10 &&
    validTime(time) &&
    +duration > 0 &&
    +duration <= 720 &&
    Number.isInteger(+duration)
  const begins = valid ? localStart(date, time, zone) : row.starts_at
  const end = Date.parse(begins) + Number(duration) * 60000
  const next = valid
    ? {
        ...row,
        starts_at: begins,
        ends_at: new Date(end).toISOString(),
        requires_mark: end <= now,
        is_exception: !!row.series_id || row.is_exception,
      }
    : row
  // Only the synthetic schedule is visible here. In the app the API returns conflicts.
  const busy = plan.find(
    (item) =>
      item.status === 'planned' &&
      item.id !== row.id &&
      Date.parse(item.starts_at) < end &&
      Date.parse(item.ends_at) > Date.parse(begins),
  )
  return (
    <DialogPanel title="Перенести занятие" onClose={() => (dirty ? ask(true) : show(null))}>
      {discard ? (
        <div className="bk-flow">
          <strong>Выйти без сохранения?</strong>
          <Action onClick={() => ask(false)}>Остаться</Action>
          <Action variant="outline" onClick={() => show(null)}>
            Выйти
          </Action>
        </div>
      ) : (
        <form
          className="bk-flow"
          onChange={() => warn(false)}
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid || !dirty) return
            if (busy && !confirm) {
              warn(true)
              return
            }
            setPlan((list) =>
              list
                .map((x) => (x.id === row.id ? next : x))
                .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
            )
            notify('Новое время — ' + span(next))
            show(null)
          }}
        >
          <h3>{row.student_name}</h3>
          <div className="bk-well">
            <small>Было (МСК)</small>
            <strong>
              {dayLabel(lessonDate(row))}, {span(row)}
            </strong>
            <ArrowDown size={16} />
            <small>Станет (МСК)</small>
            <b>{valid ? dayLabel(date) + ', ' + span(next) : 'Укажите время'}</b>
          </div>
          <div className="bk-row">
            <CalendarDays size={18} />
            <strong>Новое время</strong>
          </div>
          <Field
            label="Дата"
            required
            type="date"
            min="2020-01-01"
            max="2099-12-31"
            value={date}
            onChange={(e) => update(e.target.value)}
          />
          <div className="bk-pair">
            <TimeField
              label="Начало, МСК"
              className="fl-field"
              initialTime={clock(row.starts_at, zone)}
              value={time}
              onChange={(value) => {
                start(value)
                warn(false)
              }}
            />
            <Field
              label="Минуты"
              required
              type="number"
              min={1}
              max={720}
              value={duration}
              onChange={(e) => change(e.target.value)}
            />
          </div>
          {row.series_id && (
            <div className="bk-note-box" data-tone="blue">
              <Clock3 size={18} />
              Изменится только этот урок. Остальные занятия серии останутся на своих местах.
            </div>
          )}
          {busy && confirm && (
            <div role="alert" className="bk-note-box" data-tone="peach">
              Пересечение — {busy.student_name}, {span(busy)}. Измените время или подтвердите
              совпадение.
            </div>
          )}
          <Action disabled={!valid || !dirty} type="submit">
            {confirm && busy ? 'Сохранить с пересечением' : 'Сохранить время'}
          </Action>
          <Action
            variant="plain"
            onClick={() => (dirty ? ask(true) : show({ kind: 'lesson', row }))}
          >
            Назад
          </Action>
        </form>
      )}
    </DialogPanel>
  )
}
