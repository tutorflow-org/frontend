import { expect, it } from 'vitest'
import type { Models } from '../src/api/client'
import { canReview, deadline, dueInput, returnDeadline } from '../src/features/homework/summary'

it('BR-026 сохраняет исходный момент при редактировании срока в повторный час', () => {
  const zone = 'Europe/Berlin'
  const original = '2026-10-25T01:30:00Z'
  const local = dueInput(original, zone)
  expect(local).toBe('2026-10-25T02:30')
  expect(deadline(local, zone, original)).toBe(original)
  expect(() => deadline(local, zone)).toThrow()
  expect(deadline('', zone, original)).toBeNull()
})

it('при возврате сохраняется будущий срок, его можно снять вручную', () => {
  const original = '2026-10-25T01:30:00Z'
  const cutoff = Date.parse(original)
  const zone = 'Europe/Berlin'
  const previous = returnDeadline(original, cutoff - 1)
  expect(deadline(dueInput(previous, zone), zone, previous)).toBe(original)
  expect(deadline('', zone, previous)).toBeNull()
  expect(returnDeadline(original, cutoff)).toBeNull()
  expect(returnDeadline(original, cutoff + 1)).toBeNull()
  expect(returnDeadline(null, cutoff)).toBeNull()
})

const work: Models['TeacherWork'] = {
  id: 'work',
  student_id: 'student',
  tutor_id: 'tutor',
  connection_id: 'connection',
  batch_id: 'batch',
  lesson_id: null,
  archived: false,
  disconnected: false,
  title: 'Пробная работа',
  instruction: '',
  files: [],
  completion: 'solution',
  grading: 'points',
  maximum: '4',
  grade: null,
  status: 'submitted',
  version: 'v1',
  assigned_at: '2026-10-20T09:00:00Z',
  due_at: null,
  graded_at: null,
  first_submitted_at: '2026-10-21T09:00:00Z',
  submitted_at: '2026-10-21T09:00:00Z',
  changed_at: '2026-10-21T09:00:00Z',
}

it('перед повторной проверкой учитывает актуальное состояние работы и связи', () => {
  for (const action of ['grade', 'return'] as const) {
    expect(canReview(work, action)).toBe(true)
    expect(canReview({ ...work, status: 'graded' }, action)).toBe(true)
    expect(canReview({ ...work, archived: true }, action)).toBe(false)
    expect(canReview({ ...work, disconnected: true }, action)).toBe(false)
    expect(canReview({ ...work, status: 'assigned' }, action)).toBe(false)
    expect(canReview({ ...work, status: 'revision' }, action)).toBe(false)
    expect(canReview({ ...work, status: 'cancelled' }, action)).toBe(false)
  }
  const offline = { ...work, connection_id: null, status: 'assigned' as const }
  expect(canReview(offline, 'grade')).toBe(true)
  expect(canReview(offline, 'return')).toBe(false)
})
