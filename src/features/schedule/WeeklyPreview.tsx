import { Temporal } from '@js-temporal/polyfill'
import type { Lesson, Models } from '../../api/client'
import { dateOf, clock, day, lessonTime, timezoneLabel } from '../../shared/time'
import { dayNames, shortDate, type weeklyRange } from './weekly'
import { Exceptions } from './LessonRemoval'

export function WeeklyPreview({
  range,
  days,
  start,
  zone,
  localZone,
  instant,
  row,
  preview,
  until,
}: {
  range: ReturnType<typeof weeklyRange>
  days: number[]
  start: string
  zone: string
  localZone: string
  instant?: string
  row?: Lesson
  preview?: Models['LessonRemovalPreview']
  until: string
}) {
  const removed = row?.series_days?.filter((d) => !days.includes(d)) ?? []
  const dropped = preview?.items.filter(
    (item) =>
      item.paid_on &&
      item.series_date &&
      ((until && item.series_date > until) || !days.includes(day(item.series_date).dayOfWeek)),
  )
  return (
    <div className="weekly-summary" aria-live="polite" data-ui="weekly-preview">
      {range && (
        <>
          <strong>
            {dayNames(days)}
            {start && ' · ' + start}
          </strong>
          <small>
            С {shortDate(range.first)}
            {range.last
              ? ' по ' + shortDate(range.last) + ' · занятий ' + range.count
              : ' · без даты окончания'}
          </small>
          {zone !== localZone && instant && (
            <small>
              График в поясе {zone}. Ближайшее по местному времени —{' '}
              {shortDate(dateOf(instant, localZone))}, {clock(instant, localZone)}{' '}
              {timezoneLabel(instant, localZone)}.
            </small>
          )}
        </>
      )}
      {!range && (
        <small>
          {!days.length ? 'Выберите дни недели.' : 'В этом периоде нет выбранных дней.'}
        </small>
      )}
      {row && (
        <>
          <small>
            Изменятся повторы с {shortDate(row.series_date ?? dateOf(row.starts_at, zone))}. Разовые
            переносы и цены оплаченных занятий сохранятся.
          </small>
          {!!removed.length && <small>Убираем дни — {dayNames(removed)}.</small>}
          {preview && <Exceptions preview={preview} zone={zone} row={row} />}
          {!!dropped?.length && (
            <small>
              Останутся в истории как «Отменено · Оплачено» —{' '}
              {dropped.map((item) => shortDate(dateOf(item.starts_at, zone))).join(', ')}.
            </small>
          )}
        </>
      )}
    </div>
  )
}

export function previewInterval(instant: string, duration: string, zone: string) {
  const length = Number(duration)
  if (!Number.isInteger(length) || length < 1 || length > 720) return
  const end = Temporal.Instant.from(instant).add({ minutes: length }).toString()
  return lessonTime({ starts_at: instant, ends_at: end }, zone)
}
