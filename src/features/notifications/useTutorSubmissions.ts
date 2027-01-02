import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import type { Work } from '../homework/summary'

export type Submission = { title: string; student?: string }

const page = { status: 'submitted', active_only: true, offset: 0, limit: 26 } as const

export function useTutorSubmissions(events: Models['NoticeView'][]) {
  const { api, profile, students } = useWorkspace()
  const cache = useQueryClient()
  const wanted = new Set<string>()
  if (profile.role === 'tutor') {
    for (const event of events)
      if (event.kind === 'homework_submitted' && event.homework_id) wanted.add(event.homework_id)
  }

  const works = new Map<string, Models['TeacherWork']>()
  function collect(rows: Work[]) {
    for (const row of rows) {
      if (!wanted.has(row.id) || !('student_id' in row) || row.archived || row.disconnected)
        continue
      works.set(row.id, row)
    }
  }
  const key = ['workspace', 'homework', profile.id]
  if (wanted.size) {
    // Уже открытые «Задания» и «Требует внимания» могут содержать все нужные работы.
    const lists = cache.getQueriesData<Work[]>({
      queryKey: key,
      predicate: ({ queryKey, state }) =>
        (queryKey[3] === 'inbox' || queryKey[3] === 'list') &&
        state.status === 'success' &&
        !state.isInvalidated,
    })
    for (const [, rows] of lists) if (rows) collect(rows)
  }

  // Сервер не принимает набор ID. Ограничиваем поиск одной страницей без запросов
  // к отдельным карточкам. Старые решения всё равно открываются по ID из уведомления.
  const pending = useQuery({
    queryKey: [...key, 'list', page],
    queryFn: ({ signal }) => api.homework.list(false, page, signal),
    enabled: wanted.size > works.size,
    staleTime: 20_000,
    retry: false,
  })
  if (pending.data && !pending.isError && wanted.size) collect(pending.data)

  // При прямом входе в уведомления каталог ещё не загружен в Cabinet.
  const directory = useQuery({
    queryKey: ['workspace', 'students', profile.id],
    queryFn: ({ signal }) => api.students(signal),
    enabled: works.size > 0 && !students.length,
    retry: false,
  })
  const result = new Map<string, Submission>()
  if (!works.size) return result
  const people = students.length ? students : (directory.data ?? [])
  const names = new Map(people.map(({ id, name }) => [id, name]))
  for (const work of works.values()) {
    result.set(work.id, { title: work.title, student: names.get(work.student_id) })
  }
  return result
}
