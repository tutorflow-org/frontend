import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { workspaceApi } from '../src/api/client'
import { progressApi, sharedReportLinks } from '../src/api/progress'
import { http } from '../src/api/transport'
import { Progress, StudentSummary } from '../src/features/progress/Progress'
import {
  groupResults,
  workGroups,
  periodFromSearch,
  lastDays,
  periodError,
  reportLines,
  resultLabel,
  type Result,
  type Summary,
} from '../src/features/progress/model'
import { WorkspaceContext, type Workspace } from '../src/shared/workspace'

vi.mock('../src/api/transport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/transport')>()
  return {
    ...actual,
    http: {
      GET: vi.fn(async () => ({ data: {} })),
      POST: vi.fn(async () => ({ data: {} })),
    },
  }
})

const row: Result = {
  id: 'attempt-1',
  title: 'Графики',
  status: 'graded',
  due_at: null,
  grade: 0,
  maximum: 3,
  grading: 'points',
  attempt: 1,
  issue_id: 'issue-1',
  version_id: 'version-1',
  review_positions: [5, 9],
  skipped_positions: [12],
}
const summary: Summary = {
  lessons: 4,
  cancelled_lessons: 1,
  assignments: 1,
  results: [row, { ...row, id: 'attempt-2', attempt: 2, grade: null, status: 'submitted' }],
  check: ['attempt-2'],
  revise: [],
  overdue: [],
  best: ['attempt-1'],
  next_steps: ['Разобрать график'],
}

describe('BR-032. Прогресс', () => {
  it('восстанавливает период из ссылки и не передаёт ошибочную дату в календарь', () => {
    const read = (params: string) => periodFromSearch(new URLSearchParams(params), '2027-01-01')
    expect(read('days=7')).toEqual({ start: '2026-12-26', end: '2027-01-01' })
    expect(read('days=90&from=2026-12-12&to=2026-12-19')).toEqual({
      start: '2026-12-12',
      end: '2026-12-19',
    })
    expect(read('from=2026-02-29&to=abc')).toEqual({ start: '', end: '' })
  })

  it('считает выдачу один раз и показывает попытки с ошибкой или пропуском', () => {
    const onlySkip = { ...row, id: 'attempt-3', issue_id: 'issue-2', review_positions: [] }
    const passed = {
      ...row,
      id: 'attempt-4',
      issue_id: 'issue-3',
      review_positions: [],
      skipped_positions: [],
    }
    const groups = workGroups({ ...summary, results: [...summary.results, onlySkip, passed] })
    expect(groups.all).toHaveLength(3)
    expect(groups.review.map(([key]) => key)).toEqual(['issue-1', 'issue-2'])
    expect(groups.check).toEqual([['issue-1', summary.results]])
    expect(groups.revise).toEqual([])
  })

  it('учитывает оба дня, в том числе в високосном году', () => {
    expect(lastDays('2028-03-01', 2)).toEqual({ start: '2028-02-29', end: '2028-03-01' })
    expect(periodError({ start: '2028-01-01', end: '2028-12-31' })).toBe('')
    expect(periodError({ start: '2028-01-01', end: '2029-01-01' })).toContain('366')
    expect(periodError({ start: '2028-01-05', end: '2028-01-01' })).toBeTruthy()
    expect(periodError({ start: '', end: '2028-01-01' })).toBeTruthy()
  })

  it('различает ноль, отметку, зачёт и незавершённую проверку', () => {
    expect(resultLabel(row)).toBe('0 из 3')
    expect(resultLabel({ ...row, grading: 'pass' })).toBe('Не зачтено')
    expect(resultLabel({ ...row, grading: 'auto', grade: 1 })).toBe('Зачтено')
    expect(resultLabel({ ...row, grading: 'mark', grade: 4 })).toBe('Отметка 4')
    expect(resultLabel(summary.results[1]!)).toBe('На проверке')
  })

  it('не объединяет разные выдачи одной версии теста', () => {
    const groups = groupResults([
      ...summary.results,
      { ...row, id: 'attempt-3', issue_id: 'issue-2' },
    ])
    expect(groups.map(([id, rows]) => [id, rows.length])).toEqual([
      ['issue-1', 2],
      ['issue-2', 1],
    ])
  })

  it('отделяет идентификатор связи от идентификатора ученика и передаёт владельца', async () => {
    const owner = { 'X-Expected-Account': 'user' }
    const api = progressApi(owner)
    const query = lastDays('2026-12-02', 7)
    const signal = new AbortController().signal
    await api.mine('connection', query, signal)
    await api.student('card', query, signal)
    expect(http.GET).toHaveBeenCalledWith('/api/student/progress/{connection_id}', {
      signal,
      params: { header: owner, path: { connection_id: 'connection' }, query },
    })
    expect(http.GET).toHaveBeenCalledWith('/api/students/{student_id}/progress', {
      signal,
      params: { header: owner, path: { student_id: 'card' }, query },
    })
  })
})

describe('BR-033. Отчёт', () => {
  it('в предпросмотр не попадают служебные ID, номера ошибок и подсказки для урока', () => {
    expect(reportLines(summary)).toEqual([
      'Проведено занятий — 4',
      'Отменено занятий — 1',
      'Выдано работ — 1',
      'Графики, попытка 1 — 0 из 3 баллов',
      'Графики, попытка 2 — на проверке',
    ])
  })

  it('выдаёт ссылки только для текущего отчёта и только на сервере приложения', () => {
    const path = '/api/shared-reports/abc/token'
    expect(sharedReportLinks('abc', path)).toEqual({ page: path, pdf: path + '/pdf' })
    for (const invalid of [
      null,
      path + '/pdf',
      path + '?id=1',
      path + '/../x',
      'https://example.test' + path,
    ])
      expect(sharedReportLinks('abc', invalid)).toBeNull()
    expect(sharedReportLinks('other', path)).toBeNull()
  })

  it('отдельно сохраняет, скачивает, открывает и отзывает доступ', async () => {
    const owner = { 'X-Expected-Account': 'user' }
    const api = progressApi(owner)
    const body = { name: 'Ученица', comment: '', ...lastDays('2026-12-10', 30) }
    const signal = new AbortController().signal
    await api.create('student', body).send('key')
    expect(http.POST).toHaveBeenCalledWith('/api/students/{student_id}/reports', {
      body,
      params: { path: { student_id: 'student' }, header: { ...owner, 'Idempotency-Key': 'key' } },
    })
    await api.reports('student', 6, 7, signal)
    expect(http.GET).toHaveBeenCalledWith('/api/students/{student_id}/reports', {
      signal,
      params: { path: { student_id: 'student' }, header: owner, query: { offset: 6, limit: 7 } },
    })
    await api.pdf('report')
    expect(http.GET).toHaveBeenCalledWith('/api/reports/{report_id}/pdf', {
      params: { path: { report_id: 'report' }, header: owner },
      parseAs: 'blob',
    })
    for (const active of [true, false]) {
      const key = active ? 'publish' : 'revoke'
      await api.share('report', active, key)
      expect(http.POST).toHaveBeenCalledWith('/api/reports/{report_id}/link', {
        body: { active },
        params: { path: { report_id: 'report' }, header: { ...owner, 'Idempotency-Key': key } },
      })
    }
  })
})

function render(role: 'student' | 'tutor', mini = false) {
  const today = '2026-12-01'
  const cache = new QueryClient()
  const subject = role === 'tutor' ? 'card-1' : 'link-1'
  const root = ['workspace', 'progress', 'user']
  cache.setQueryData([...root, 'choices', today], [{ id: subject, name: 'Маша' }])
  cache.setQueryData([...root, 'summary', subject, null, lastDays(today, 30)], summary)
  cache.setQueryData([...root, 'reports', subject, 0], [])
  const value: Workspace = {
    api: workspaceApi('user'),
    profile: {
      id: 'user',
      role,
      name: 'Маша',
      display_name: 'Маша',
      has_photo: false,
      timezone: null,
    },
    today,
    now: Date.parse(today + 'T23:30:00Z'),
    zone: 'Europe/Moscow',
    students: [],
    lessons: [],
    close: vi.fn(),
    open: vi.fn(),
    notify: vi.fn(),
    logout: vi.fn(),
  }
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/' + role + '/progress']}>
      <QueryClientProvider client={cache}>
        <WorkspaceContext.Provider value={value}>
          {mini ? <StudentSummary studentId={subject} /> : <Progress />}
        </WorkspaceContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  cache.clear()
  return html
}

it('показывает все попытки обеим ролям, отчёты только репетитору', () => {
  const tutor = render('tutor')
  const pupil = render('student')
  for (const html of [tutor, pupil]) {
    expect(html).toContain('Попытка 2')
    expect(html).toContain('Разобрать № 5, 9')
    expect(html).toContain('Пропущены № 12')
    expect(html).toContain('Лучшая')
  }
  expect(tutor).toContain('Создать отчёт')
  expect(tutor).toContain('/tutor/bank?issue=issue-1')
  expect(pupil).not.toContain('Создать отчёт')
  expect(pupil).toContain('/student/tests?issue=issue-1')
  expect(render('tutor', true)).toContain('/tutor/progress?student=card-1')
})

it('в обеих ролях показывает даты и выбранный период в одном фильтре', () => {
  for (const role of ['student', 'tutor'] as const) {
    const filter = render(role).split('data-ui="progress-filters"')[1]?.split('</section>')[0]
    expect(filter).toContain(role === 'student' ? 'Репетитор' : 'Ученик')
    expect(filter).toContain('Открыть календарь, С')
    expect(filter).toContain('Открыть календарь, По')
    expect(filter).toContain('aria-pressed="false">7 дней')
    expect(filter).toContain('aria-pressed="true">30 дней')
    expect(filter).toContain('aria-pressed="false">90 дней')
  }
})
