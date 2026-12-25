import { expect, it } from 'vitest'
import type { Lesson } from '../src/api/client'
import { arrange, visibleOn } from '../src/shared/calendar'
import { attention, dateOf, isLive, localStart } from '../src/shared/time'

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
  expect(visibleOn(night, '2026-12-26', 'UTC')).toBe(true)
  expect(visibleOn({ ...night, ends_at: '2026-12-26T00:00Z' }, '2026-12-26', 'UTC')).toBe(false)
  expect(arrange([night], 'UTC', '2026-12-26')[0]).toMatchObject({ start: 0, end: 30 })
})
