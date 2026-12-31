import { expect, it } from 'vitest'
import type { Models } from '../src/api/client'
import {
  answerUnavailable,
  canReview,
  deadline,
  draftChanged,
  dueInput,
  returnDeadline,
} from '../src/features/homework/summary'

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

const student: Models['StudentDetails'] = {
  work: {
    id: 'work',
    tutor_id: 'tutor',
    lesson_id: null,
    archived: false,
    title: 'Пробный ответ',
    instruction: '',
    files: [],
    completion: 'solution',
    grading: 'pass',
    maximum: null,
    status: 'assigned',
    assigned_at: work.assigned_at,
    due_at: '2026-10-25T01:30:00Z',
    first_submitted_at: null,
    submitted_at: null,
    grade: null,
    graded_at: null,
    version: 'v2',
    changed_at: work.changed_at,
  },
  events: [],
  draft: { text: 'Мой пример', files: ['first'] },
}

it('после обновления версии разрешает продолжить только открытую работу в пределах нового срока', () => {
  const task = student.work
  const now = Date.parse(task.due_at!)
  expect(answerUnavailable(task, now)).toContain('истёк')
  expect(answerUnavailable({ ...task, due_at: null }, now)).toBe('')
  expect(answerUnavailable(task, now - 1)).toBe('')
  expect(answerUnavailable({ ...task, archived: true }, now - 1)).toBeTruthy()
  expect(answerUnavailable({ ...task, status: 'graded' }, now - 1)).toBeTruthy()
  expect(answerUnavailable({ ...task, status: 'cancelled' }, now - 1)).toBeTruthy()
})

it('замечает изменения черновика в другой вкладке даже без смены версии задания', () => {
  expect(
    draftChanged(student, { ...student, draft: { text: 'Мой пример', files: ['first'] } }),
  ).toBe(false)
  expect(
    draftChanged(student, { ...student, draft: { text: 'Другая запись', files: ['first'] } }),
  ).toBe(true)
  expect(
    draftChanged(student, { ...student, draft: { text: 'Мой пример', files: ['second'] } }),
  ).toBe(true)
  expect(draftChanged(student, { ...student, draft: null })).toBe(true)
})
