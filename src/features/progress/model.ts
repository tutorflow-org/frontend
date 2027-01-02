import type { Models } from '../../api/client'
import type { Period } from '../../api/progress'
import { day, pretty, shift } from '../../shared/time'

export type Result = Models['ResultView']
export type Summary = Models['ProgressView']

export function lastDays(today: string, count: number): Period {
  return { start: shift(today, 1 - count), end: today }
}

export function periodFromSearch(params: URLSearchParams, today: string): Period {
  const parsed = (value: string | null) => {
    if (!value) return ''
    try {
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && day(value).year > 0 ? value : ''
    } catch {
      return ''
    }
  }
  if (params.has('from') && params.has('to')) {
    return { start: parsed(params.get('from')), end: parsed(params.get('to')) }
  }
  const days = Number(params.get('days'))
  return lastDays(today, days === 7 || days === 90 ? days : 30)
}

export function periodError({ start, end }: Period) {
  if (!start || !end) return 'Укажите начало и конец периода.'
  try {
    const days = day(start).until(day(end)).days
    if (days < 0) return 'Дата окончания раньше начала периода.'
    if (days > 365) return 'Выберите период не длиннее 366 дней.'
    if (end < '9999-12-31' && start > '0000-12-31') return ''
  } catch {
    return 'Проверьте даты.'
  }
  return 'Проверьте даты.'
}

export function dates({ start, end }: Period) {
  const label = (value: string) =>
    pretty(value, { day: 'numeric', month: 'short', year: 'numeric' }).replace(' г.', '')
  return start === end ? label(start) : label(start) + ' — ' + label(end)
}

const states: Record<string, string> = {
  assigned: 'Выдано',
  submitted: 'На проверке',
  revision: 'На доработке',
  started: 'Начато',
}

export function resultLabel(row: Result) {
  if (row.status !== 'graded' || row.grade === null) return states[row.status] ?? 'Без оценки'
  if (row.grading === 'auto' || row.grading === 'pass') return row.grade ? 'Зачтено' : 'Не зачтено'
  if (row.grading === 'mark') return 'Отметка ' + row.grade
  const points = row.grade.toLocaleString('ru-RU')
  return row.maximum ? points + ' из ' + row.maximum.toLocaleString('ru-RU') : 'Баллы — ' + points
}

export const metrics = (data: Summary) => [
  { title: 'Проведено занятий', count: data.lessons },
  { title: 'Отменено занятий', count: data.cancelled_lessons },
  { title: 'Выдано работ', count: data.assignments },
]

export function reportLines(data: Summary) {
  return [
    ...metrics(data).map(({ title, count }) => title + ' — ' + count),
    ...data.results.map((row) => {
      const attempt = row.attempt === null ? '' : ', попытка ' + row.attempt
      const suffix =
        row.status === 'graded' && row.grade !== null && row.grading === 'points'
          ? row.grade + (row.maximum ? ' из ' + row.maximum : '') + ' баллов'
          : resultLabel(row).toLocaleLowerCase('ru')
      return row.title + attempt + ' — ' + suffix
    }),
  ]
}

export function groupResults(rows: Result[]) {
  const groups = new Map<string, Result[]>()
  for (const result of rows) {
    const key = result.issue_id ?? result.id
    const attempts = groups.get(key)
    if (attempts) attempts.push(result)
    else groups.set(key, [result])
  }
  return [...groups]
}

// Одна выдача может содержать несколько попыток. В счётчике она занимает одну строку.
export function workGroups(data: Summary) {
  const all = groupResults(data.results)
  const matches = (ids: string[]) => {
    const set = new Set(ids)
    return all.filter(([, rows]) => rows.some((row) => set.has(row.id)))
  }
  return {
    all,
    check: matches(data.check),
    revise: matches(data.revise),
    overdue: matches(data.overdue),
    review: all.filter(([, rows]) =>
      rows.some((row) => row.review_positions.length || row.skipped_positions.length),
    ),
  }
}

export type ResultFilter = keyof ReturnType<typeof workGroups>
