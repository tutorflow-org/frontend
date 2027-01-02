import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { workspaceApi, type Models } from '../src/api/client'
import { WorkspaceContext, type Workspace } from '../src/shared/workspace'
import { homeworkInbox } from '../src/features/homework/inbox'
import { WorkSummary } from '../src/features/homework/WorkSummary'
import {
  answerUnavailable,
  canReview,
  deadline,
  draftChanged,
  dueInput,
  returnDeadline,
  studentState,
  workStatus,
  workTimeLabel,
  type Details,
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

it('BR-037. На главную и в «Нужно сделать» попадают только доступные задания', () => {
  const task = student.work
  const due = Date.parse(task.due_at!)
  for (const status of ['assigned', 'revision'] as const) {
    const pending = { ...task, status }
    expect(studentState(pending, due - 1)).toMatchObject({ needed: true, overdue: false })
    expect(studentState(pending, due)).toMatchObject({ needed: false, overdue: true })
    expect(workStatus(pending, due)).toMatchObject({
      label: status === 'assigned' ? 'Выдано' : 'На доработке',
      overdue: true,
      hint: null,
    })
    expect(studentState({ ...pending, due_at: null }, due + 1).needed).toBe(true)
    const archived = { ...pending, archived: true }
    expect(studentState(archived, due)).toMatchObject({ needed: false, overdue: false })
    expect(studentState(archived, due - 1).action).toBeNull()
    expect(workStatus(archived, due)).toMatchObject({
      hint: 'Занятия приостановлены',
      overdue: false,
    })
  }
  expect(studentState(task, due - 1).action).toBe('Прислать решение')
  expect(studentState({ ...task, completion: 'check' }, due - 1).action).toBe('Отметить выполнение')
  expect(studentState({ ...task, status: 'revision' }, due - 1).action).toBe('На доработке')
})

it('BR-026, BR-030. Срок закрывает замену, но не делает принятый ответ просроченным', () => {
  const task = student.work
  const due = Date.parse(task.due_at!)
  const submitted = { ...task, status: 'submitted' as const }
  expect(workStatus(submitted, due)).toMatchObject({ label: 'На проверке', overdue: false })
  expect(answerUnavailable(submitted, due)).toContain('На проверке')
  expect(answerUnavailable(submitted, due - 1)).toBe('')
  for (const status of ['submitted', 'graded', 'cancelled'] as const)
    for (const now of [due - 1, due, due + 1])
      expect(studentState({ ...task, status }, now)).toMatchObject({
        needed: false,
        overdue: false,
        action: null,
      })
  expect(workStatus({ ...task, status: 'cancelled' }, due)).toMatchObject({
    label: 'Отменено',
    overdue: false,
  })
})

it('BR-027. Нулевой балл и незачёт видны в проверенной работе', () => {
  const graded = { ...student.work, status: 'graded' as const, grade: '0' }
  const now = Date.parse(graded.due_at!)
  expect(workStatus(graded, now)).toMatchObject({ label: 'Проверено', result: 'Не зачтено' })
  expect(workStatus({ ...graded, grading: 'points', maximum: '4' }, now).result).toBe('0 из 4')
  expect(workStatus({ ...graded, grading: 'auto', grade: '1' }, now).result).toBe('Зачтено')
  expect(workStatus(work, now)).toMatchObject({ label: 'На проверке', result: '' })
})

it('дата задания учитывает пояс кабинета и сохраняет год на границе декабря и января', () => {
  const value = '2026-12-31T21:15:00Z'
  expect(workTimeLabel(value, 'Europe/Moscow', '2026-12-31')).toBe('1 января 2027, 00:15')
  expect(workTimeLabel(value, 'Europe/Moscow', '2027-01-01')).toBe('1 января, 00:15')
  expect(workTimeLabel(value, 'UTC', '2026-12-31')).toBe('31 декабря, 21:15')
})

it('при раздельном выводе статуса и действия не повторяет «На доработке»', () => {
  const now = Date.parse(student.work.due_at!) - 1
  expect(workStatus(student.work, now)).toMatchObject({ label: 'Выдано', hint: 'Прислать решение' })
  expect(workStatus({ ...student.work, status: 'revision' }, now)).toMatchObject({
    label: 'На доработке',
    hint: null,
  })
})

it('BR-037. Находит задание без срока за полной страницей работ на проверке', async () => {
  const api = workspaceApi('student')
  const profile: Models['ProfileView'] = {
    id: 'student',
    role: 'student',
    display_name: 'Лев',
    name: 'Лев',
    has_photo: false,
    timezone: null,
  }
  const first = Array.from({ length: 100 }, (_, i) => ({
    ...student.work,
    status: 'submitted' as const,
    id: String(i),
  }))
  const list = vi
    .spyOn(api.homework, 'list')
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce([{ ...student.work, due_at: null }])
  const signal = new AbortController().signal
  const rows = await homeworkInbox({ api, profile }).queryFn({ signal })
  const now = Date.parse(student.work.due_at!)
  expect(rows.filter((row) => studentState(row, now).needed).map((row) => row.id)).toEqual(['work'])
  expect(rows.filter((row) => studentState(row, now).overdue)).toHaveLength(0)
  expect(list.mock.calls).toEqual(
    [0, 100].map((offset) => [true, { active_only: true, offset, limit: 100 }, signal]),
  )
})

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

function renderWork(data: Details) {
  const role = 'student_id' in data.work ? 'tutor' : 'student'
  const value: Workspace = {
    api: workspaceApi(role),
    profile: { id: role, name: 'Лев', display_name: 'Лев', role, has_photo: false, timezone: null },
    today: '2026-10-24',
    zone: 'UTC',
    now: Date.parse('2026-10-24T11:00:00Z'),
    students: [],
    lessons: [],
    close: vi.fn(),
    open: vi.fn(),
    logout: vi.fn(),
    notify: vi.fn(),
  }
  return renderToStaticMarkup(
    createElement(WorkspaceContext.Provider, { value }, createElement(WorkSummary, { data })),
  )
}

const sent: Models['HomeworkEvent'] = {
  id: 'answer',
  kind: 'submitted',
  actor_id: 'student',
  occurred_at: '2026-10-21T09:00:00Z',
  answer: '3000 рублей',
  files: [],
  title: null,
  instruction: null,
  grade: null,
  due_at: null,
  comment: null,
}
const checked: Models['HomeworkEvent'] = {
  ...sent,
  id: 'review',
  kind: 'graded',
  actor_id: 'tutor',
  occurred_at: '2026-10-22T11:00:00Z',
  grade: '5.0',
  comment: 'Всё верно',
  answer: null,
}

it('BR-027. Текущая оценка видна один раз вместе с комментарием репетитора', () => {
  const html = renderWork({
    work: { ...student.work, status: 'graded', grading: 'mark', grade: '5.0' },
    events: [sent, checked],
    draft: null,
  })
  expect(html).toContain('Ваш ответ')
  expect(html).toContain('3000 рублей')
  expect(html).toContain('Проверка репетитора')
  expect(html.match(/Оценка 5/g)).toHaveLength(1)
  expect(html).toContain('Оценка 5</strong>')
  expect(html).toContain('Всё верно')
  expect(html).not.toContain('История изменений')
})

it('BR-030. При замене решения и исправлении оценки предыдущие версии доступны в истории', () => {
  const replaced = {
    ...sent,
    id: 'version',
    occurred_at: '2026-10-21T10:00:00Z',
    answer: 'Новый ответ',
  }
  const [current, history] = renderWork({
    work: { ...work, status: 'graded', submitted_at: replaced.occurred_at, grade: '0.0' },
    events: [
      sent,
      replaced,
      { ...checked, grade: '3.5' },
      {
        ...checked,
        id: 'updated',
        occurred_at: '2026-10-23T09:00:00Z',
        grade: '0.0',
        comment: 'Ошибка в расчёте',
      },
    ],
  }).split('<details')
  expect(current).toContain('Ответ ученика')
  expect(current).toContain('Новый ответ')
  expect(current).toContain('Первая сдача')
  expect(current).toContain('0 из 4')
  expect(current).not.toContain('3.5 из 4')
  expect(current).not.toContain('Всё верно')
  expect(history).toContain('3000 рублей')
  expect(history).toContain('3.5 из 4')
  expect(history).toContain('Всё верно')
})

it('BR-030. После возврата старая оценка остаётся только в истории', () => {
  const [current, history] = renderWork({
    work: { ...student.work, status: 'revision', grading: 'mark' },
    events: [
      sent,
      checked,
      {
        ...checked,
        kind: 'returned',
        id: 'revision',
        occurred_at: '2026-10-23T11:00:00Z',
        grade: null,
        comment: 'Уточни формулу',
      },
    ],
    draft: null,
  }).split('<details')
  expect(current).toContain('Что доработать')
  expect(current).toContain('Уточни формулу')
  expect(current).not.toContain('Оценка 5')
  expect(history).toContain('Оценка 5')
})

it('BR-027. Отметка о выполнении и автоматический зачёт не приписываются репетитору', () => {
  const html = renderWork({
    work: { ...student.work, completion: 'check', grading: 'auto', status: 'graded', grade: '1' },
    events: [
      { ...sent, answer: null },
      { ...checked, actor_id: null, grade: '1', comment: null },
    ],
    draft: null,
  })
  expect(html).toContain('Вы отметили выполнение')
  expect(html).toContain('Автоматическая проверка')
  expect(html.match(/Зачтено/g)).toHaveLength(1)
  expect(html).not.toContain('Проверка репетитора')
})
