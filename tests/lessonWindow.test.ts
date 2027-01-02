import { expect, it } from 'vitest'
import type { Lesson } from '../src/api/client'
import { lessonWindow, overviewComplete } from '../src/learning/lessonWindow'

const zone = 'Europe/Moscow'
const today = '2026-12-03'
const at = (date: string) => ({ starts_at: date + 'T09:00:00Z', status: 'planned' }) as Lesson

it('использует начало недели и дня в часовом поясе кабинета', () => {
  expect(lessonWindow('/', today, zone)).toEqual({
    scope: 'overview',
    start: '2026-11-29T21:00:00Z',
  })
  expect(lessonWindow('/students', today, zone)).toEqual({ start: '2026-12-02T21:00:00Z' })
  expect(lessonWindow('/attention', today, zone)).toEqual({ scope: 'attention' })
})

it('не обрезает неделю, второй день после каникул и уроки на границе страниц', () => {
  const complete = (...dates: string[]) => overviewComplete(dates.map(at), today, zone)
  expect(complete(today, '2026-12-04', '2026-12-06')).toBe(false)
  expect(complete(today, '2026-12-04', '2026-12-07')).toBe(true)
  expect(complete('2026-11-01', today, '2027-01-11', '2027-01-11')).toBe(false)
  expect(complete('2026-11-01', today, '2027-01-11', '2027-01-15')).toBe(true)
})
