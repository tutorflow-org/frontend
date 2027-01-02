import { describe, expect, it } from 'vitest'
import {
  dayPage,
  lessonCount,
  nextAgendaDays,
  outstanding,
  overviewDays,
  shownDates,
  weekCounts,
} from '../src/designbook/homeModel'
import { lesson, now, publicPlan, today, tutorPlan, zone } from '../src/designbook/model'
import { localStart, shift } from '../src/shared/time'

describe('Главная в дизайн-буке', () => {
  it('показывает две ближайшие даты с уроками, сохраняя порядок и пропуская свободные дни', () => {
    const tomorrow = shift(today, 1)
    const next = shift(today, 5)
    const a = lesson(0, tomorrow, '10:00')
    const b = lesson(1, tomorrow, '18:00')
    const c = lesson(2, next, '14:00')
    const rows = [
      lesson(3, shift(today, 6), '11:00'),
      c,
      b,
      { ...lesson(3, today, '15:00'), status: 'cancelled' as const },
      { ...lesson(3, shift(today, 2), '11:00'), student_archived: true },
      lesson(0, shift(today, -1), '14:00'),
      a,
    ]
    expect(nextAgendaDays(rows, today, zone, now)).toEqual([
      { date: tomorrow, rows: [a, b] },
      { date: next, rows: [c] },
    ])
    const earlier = { ...lesson(1, today, '09:00'), status: 'completed' as const }
    expect(nextAgendaDays([...rows, earlier], today, zone, now)).toEqual([
      { date: today, rows: [earlier] },
      { date: tomorrow, rows: [a, b] },
    ])
    expect(nextAgendaDays([c], today, zone, now)).toEqual([{ date: next, rows: [c] }])
    expect(nextAgendaDays([], today, zone, now)).toEqual([])
  })
  it('группирует по локальной дате, исключает отмену и архив и различает итог и остаток', () => {
    const past = { ...lesson(0, today, '09:00'), status: 'completed' as const }
    const unmarked = lesson(1, today, '13:15')
    const live = lesson(2, today, '14:15')
    const future = lesson(3, today, '17:00')
    const { plans, buckets } = overviewDays(
      [
        future,
        past,
        unmarked,
        live,
        { ...future, student_archived: true },
        { ...live, status: 'cancelled' },
      ],
      today,
      zone,
      now,
    )
    expect(plans[0]).toMatchObject({
      items: [past, unmarked, live, future],
      count: 4,
      remaining: 2,
    })
    expect(weekCounts(buckets, today, 0).total).toBe(4)
    expect(weekCounts(buckets, today, 1).total).toBe(0)
    expect(overviewDays([live], today, 'Pacific/Auckland', now).plans[1]?.count).toBe(1)
  })
  it('показывает переходящий через полночь урок один раз без дополнительного старта', () => {
    const row = lesson(1, shift(today, -1), '23:45', 30)
    expect(
      nextAgendaDays([row], today, zone, Date.parse(localStart(today, '00:03', zone))),
    ).toEqual([{ date: today, rows: [row] }])
    const during = overviewDays([row], today, zone, Date.parse(localStart(today, '00:03', zone)))
    expect(during.plans[0]).toMatchObject({ items: [row], count: 0, remaining: 0 })
    expect(weekCounts(during.buckets, today, 0).total).toBe(1)
    expect(overviewDays([row], today, zone, Date.parse(row.ends_at)).plans[0]?.items).toEqual([])
  })
  it('оставляет свободные даты и находит ближайший урок за пределами трёх дней', () => {
    const next = lesson(2, shift(today, 9), '11:00')
    const { plans, later } = overviewDays(
      [next, { ...lesson(0, shift(today, 5), '11:00'), status: 'cancelled' }],
      today,
      zone,
      now,
    )
    expect(plans.map((d) => d.count)).toEqual([0, 0, 0])
    expect(later).toBe(next)
  })
  it('открывает текущий урок в плотном дне и даёт долистать без пропусков в обе стороны', () => {
    const items = Array.from({ length: 14 }, (_, i) =>
      lesson(i % 4, today, String(i + 7).padStart(2, '0') + ':00', 45, 1200, 400 + i),
    )
    const info = overviewDays(items, today, zone, now).plans[0]!
    const start = dayPage(info, 0)
    expect(start).toMatchObject({ from: 7, until: 12, min: -2, max: 1 })
    const seen = []
    for (let page = start.min; page <= start.max; page++) {
      const { from, until } = dayPage(info, page)
      expect(until - from).toBeLessThanOrEqual(5)
      seen.push(...info.items.slice(from, until))
    }
    expect(seen).toEqual(items)
  })
  it('считает только видимые уроки каждой роли и перестраивает неделю после переноса', () => {
    const view = overviewDays(tutorPlan, today, zone, now)
    expect(shownDates(view.plans)).toEqual([true, true, false])
    expect(view.plans.map((d) => d.count)).toEqual([4, 2, 7])
    expect(weekCounts(view.buckets, today, 0).week.map((x) => x.count)).toEqual([
      1, 1, 4, 2, 7, 0, 0,
    ])
    const student = overviewDays(publicPlan(tutorPlan), today, zone, now)
    expect(student.plans[1]?.items.filter((x) => 'overlaps' in x && x.overlaps)).toHaveLength(2)
    expect(weekCounts(student.buckets, today, 0).total).toBe(5)
    const moved = overviewDays([lesson(0, shift(today, 7), '14:00')], today, zone, now)
    expect(weekCounts(moved.buckets, today, 0).total).toBe(0)
    expect(weekCounts(moved.buckets, today, 1).total).toBe(1)
    expect([0, 1, 2, 11, 21].map(lessonCount)).toEqual([
      '0 занятий',
      '1 занятие',
      '2 занятия',
      '11 занятий',
      '21 занятие',
    ])
  })
  it('проецирует историю ученика без денежных данных и скрытых карточек', () => {
    const before = lesson(0, shift(today, -1), '09:00', 60, 2500, 980)
    const removed = lesson(0, today, '18:00', 60, 2000, 981)
    const hidden = lesson(0, today, '16:00', 60, 1800, 982)
    const projected = publicPlan([
      { ...before, status: 'completed' },
      { ...removed, status: 'cancelled' },
      { ...hidden, student_archived: true },
    ])
    expect(projected.find((row) => row.id === before.id)).toMatchObject({ status: 'completed' })
    expect(
      projected.some(
        (row) => row.id === hidden.id || row.overlaps || 'price' in row || 'student_id' in row,
      ),
    ).toBe(false)
    expect(overviewDays(projected, today, zone, now).plans[0]?.count).toBe(1)
  })
  it('смешивает сданную работу и пропущенные отметки по времени, не добавляет долг', () => {
    const recent = lesson(0, today, '10:00')
    const older = lesson(2, shift(today, -2), '13:00')
    const privateRow = { ...older, student_archived: true }
    const closed = { ...older, status: 'completed' as const, requires_mark: false, paid_on: null }
    const rows = [older, recent, privateRow, closed]
    expect(outstanding(rows, false).map((x) => x.row)).toEqual([recent, null, older])
    expect(outstanding(rows, true).map((x) => x.row)).toEqual([recent, older])
  })
})
