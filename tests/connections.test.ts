import { describe, expect, it } from 'vitest'
import {
  invitationAddress,
  invitationToken,
  expiredInvitation,
} from '../src/features/connections/invitation'
import { calendarPeriod, nextLessons } from '../src/features/connections/studentCalendar'
import type { StudentLesson } from '../src/api/client'

describe('Приглашение и календарь', () => {
  it('держит приглашение только во фрагменте и завершает его ровно в срок', () => {
    const address = new URL(invitationAddress('https://cabinet.example', 'synthetic_-1'))
    expect(address.pathname + address.search).toBe('/invite')
    expect(invitationToken(address.hash)).toBe('synthetic_-1')
    expect(invitationToken('#wrong/value')).toBeNull()
    const end = '2026-12-01T10:00:00Z'
    expect(expiredInvitation(end, Date.parse(end))).toBe(true)
  })
  it('при переходе на летнее время запрашивает местный день длиной 23 часа', () => {
    expect(calendarPeriod('2026-03-29', 1, 'Europe/Berlin')).toEqual({
      start: '2026-03-28T23:00:00Z',
      end: '2026-03-29T22:00:00Z',
    })
  })
  it('сохраняет оба одновременных урока и не дублирует ближайший', () => {
    const row: StudentLesson = {
      id: 'a',
      tutor_id: 't1',
      tutor_name: 'Тест',
      starts_at: '2026-12-01T10:00:00Z',
      ends_at: '2026-12-01T11:00:00Z',
      overlaps: true,
      status: 'planned',
    }
    const lessons: StudentLesson[] = [
      row,
      { ...row, id: 'b', tutor_id: 't2' },
      { ...row, id: 'c', status: 'cancelled' },
    ]
    const data = { tutors: [], lessons, next_lesson: row }
    expect(nextLessons(data, Date.parse('2026-12-01T10:30Z')).map((x) => x.id)).toEqual(['a', 'b'])
    expect(nextLessons(data, Date.parse(row.ends_at))).toEqual([])
  })
})
