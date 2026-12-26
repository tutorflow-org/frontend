import { expect, it } from 'vitest'
import type { Lesson } from '../src/api/client'
import { lessonPatch } from '../src/features/schedule/lessonPatch'
import { arrange, groupLessons } from '../src/shared/calendar'
import { attention, dateOf, isLive, localStart, intervalZone, lessonTime } from '../src/shared/time'

const slot: Lesson = {
  id: 'a',
  student_id: 's',
  student_name: 'Саша',
  price: 1000,
  starts_at: '2026-12-25T10:00:00Z',
  ends_at: '2026-12-25T11:00:00Z',
  status: 'planned',
  requires_mark: false,
  series_id: null,
  series_index: null,
  series_timezone: null,
  series_date: null,
  series_days: null,
  series_until: null,
  series_start_time: null,
  series_duration: null,
  series_price: null,
  is_exception: false,
  student_archived: false,
  version: 'a'.repeat(64),
  paid_on: null,
  payment_version: null,
}
it('с завершением интервала дело появляется без ложного проведения', () => {
  const end = Date.parse(slot.ends_at)
  expect(isLive(slot, end - 1)).toBe(true)
  expect(isLive(slot, end)).toBe(false)
  expect(
    attention(
      [slot, { ...slot, status: 'cancelled' }, { ...slot, status: 'completed', price: 0 }],
      end,
    ),
  ).toEqual([slot])
})
it('платные проведённые занятия исчезают из дел после оплаты', () => {
  const done = { ...slot, status: 'completed' }
  expect(attention([done, { ...done, paid_on: '2026-12-26' }], Date.parse(slot.ends_at))).toEqual([
    done,
  ])
})
it('день календаря определяет часовой пояс профиля', () => {
  const instant = localStart('2027-01-01', '00:30', 'Asia/Krasnoyarsk')
  expect(dateOf(instant, 'UTC')).toBe('2026-12-31')
  expect(dateOf(instant, 'Asia/Krasnoyarsk')).toBe('2027-01-01')
})
it('пересечения делят ширину, соседний урок занимает всю строку', () => {
  const overlap = { ...slot, id: 'b', starts_at: '2026-12-25T10:15Z' }
  const next = { ...slot, id: 'c', starts_at: slot.ends_at, ends_at: '2026-12-25T12:00Z' }
  expect(arrange([slot, overlap, next], 'UTC', '2026-12-25').map((s) => [s.lane, s.lanes])).toEqual(
    [
      [0, 2],
      [1, 2],
      [0, 1],
    ],
  )
})

it('переходящий урок виден по обе стороны полуночи, касание границы не дублирует его', () => {
  const night = { ...slot, starts_at: '2026-12-25T23:40Z', ends_at: '2026-12-26T00:30Z' }
  const adjacent = { ...night, id: 'b', ends_at: '2026-12-26T00:00Z' }
  const dates = ['2026-12-25', '2026-12-26']
  const groups = groupLessons([night, adjacent], dates, 'UTC', true)
  expect(groups.get('2026-12-25')).toEqual([night, adjacent])
  expect(groups.get('2026-12-26')).toEqual([night])
  expect(groupLessons([night], dates, 'UTC', false).get('2026-12-26')).toEqual([])
  expect(groupLessons([night], dates.slice(1), 'UTC', true).get('2026-12-26')).toEqual([night])
  expect(arrange([night], 'UTC', '2026-12-26')[0]).toMatchObject({ start: 0, end: 30 })
})

it('в повторяющийся час различаются смещения начала и конца', () => {
  const zone = 'Europe/Berlin'
  const repeat = { ...slot, starts_at: '2027-10-31T00:30Z', ends_at: '2027-10-31T01:30Z' }
  expect(lessonTime(repeat, zone)).toBe('02:30 UTC+2 – 02:30 UTC+1')
  expect(arrange([repeat], zone, '2027-10-31')[0]).toMatchObject({ start: 150, end: 210 })
  expect(intervalZone('2027-10-25', '2027-11-01', zone)).toContain('UTC+2 → UTC+1')
  expect(intervalZone('2027-07-14', '2027-07-15', zone)).toBe('UTC+2')
})

it('соседние короткие занятия расходятся по разным колонкам', () => {
  const first = { ...slot, ends_at: '2026-12-25T10:05Z' }
  const second = { ...slot, id: 'b', starts_at: first.ends_at, ends_at: '2026-12-25T10:10Z' }
  expect(arrange([second, first], 'UTC', '2026-12-25').map((s) => [s.lane, s.lanes])).toEqual([
    [0, 2],
    [1, 2],
  ])
})

it('PATCH отличает изменённое поле от равного момента в другом поясе и явного нуля', () => {
  const initial = { starts_at: '2026-12-25T17:00:00+07:00', duration: 60, price: 1000 }
  expect(lessonPatch(slot, initial, 'one', [])).toBeNull()
  expect(lessonPatch(slot, { ...initial, price: 0 }, 'following', [])).toEqual({
    scope: 'following',
    price: 0,
    confirmed_overlaps: [],
  })
})

it('BR-061 · правка повторов сравнивается с графиком, а не с перенесённым и оплаченным уроком', () => {
  const moved = {
    ...slot,
    series_id: 'series',
    series_date: '2026-12-24',
    series_timezone: 'Asia/Krasnoyarsk',
    series_start_time: '18:00',
    series_price: 1500,
    series_duration: 90,
    series_days: [2, 4],
    is_exception: true,
    paid_on: '2026-12-01',
  }
  const input = { starts_at: '2026-12-24T11:00:00Z', duration: 90, price: 1500 }
  const weekly = { days: [2, 4], timezone: 'Asia/Krasnoyarsk', until: null }
  expect(lessonPatch(moved, input, 'following', [], weekly)).toBeNull()
  expect(lessonPatch(moved, { ...input, price: 0 }, 'following', [], weekly)).toEqual({
    scope: 'following',
    price: 0,
    confirmed_overlaps: [],
  })
  const changed = { ...weekly, days: [4] }
  expect(lessonPatch(moved, input, 'following', [], changed)).toEqual({
    scope: 'following',
    weekly: changed,
    confirmed_overlaps: [],
  })
})
