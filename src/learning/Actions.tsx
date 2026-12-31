import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { pages } from '../api/client'
import { useWorkspace } from '../shared/workspace'
import { useLive } from './context'
import { Folio, Leaves } from '../ui/fenloop/Marks'
import { canReview, moment } from '../features/homework/summary'
import { DataState } from '../ui/fenloop/DataState'

export function useActions() {
  const live = !!useLive()
  const { api, profile, now } = useWorkspace()
  const student = profile.role === 'student'
  const options = {
    enabled: live,
    refetchOnWindowFocus: true,
    staleTime: 20000,
    refetchInterval: 60000,
  }
  const work = useQuery({
    ...options,
    queryKey: ['workspace', 'homework', profile.id, 'inbox'],
    queryFn: ({ signal }) =>
      pages((offset) =>
        api.homework.list(
          student,
          { limit: 100, offset, active_only: true, ...(student ? {} : { status: 'submitted' }) },
          signal,
        ),
      ),
  })
  const tests = useQuery({
    ...options,
    queryKey: ['workspace', 'assessments', profile.id, 'inbox'],
    queryFn: ({ signal }) =>
      pages((offset) =>
        api.assessments.issues(student, { limit: 100, offset, attention_only: true }, signal),
      ),
  })
  const items = [
    ...(work.data ?? [])
      .filter((row) =>
        student
          ? (row.status === 'assigned' || row.status === 'revision') &&
            (!row.due_at || Date.parse(row.due_at) > now)
          : row.status === 'submitted' && canReview(row, 'grade'),
      )
      .map((row) => ({
        id: row.id,
        title: row.title,
        due: row.due_at,
        test: false,
        person: 'student_id' in row ? row.student_id : null,
      })),
    ...(tests.data ?? [])
      .filter(
        (row) =>
          !row.cancelled_at &&
          !row.archived &&
          (student
            ? !!row.active_attempt ||
              (!row.attempt_count && (!row.due_at || Date.parse(row.due_at) > now))
            : row.needs_review),
      )
      .map((row) => ({
        id: row.id,
        title: row.title,
        due: row.due_at,
        test: true,
        person: row.student_id,
      })),
  ].sort((a, b) => (a.due ? Date.parse(a.due) : Infinity) - (b.due ? Date.parse(b.due) : Infinity))
  return {
    live,
    items,
    waiting: live && (work.isPending || tests.isPending),
    failed: live && (work.isError || tests.isError),
    retry: () => {
      if (work.isError) void work.refetch()
      if (tests.isError) void tests.refetch()
    },
  }
}
type Tasks = ReturnType<typeof useActions>
export function WorkState({ tasks }: { tasks: Tasks }) {
  if (tasks.failed)
    return (
      <DataState kind="error" retry={tasks.retry}>
        Не удалось загрузить все задания
      </DataState>
    )
  return tasks.waiting ? <DataState kind="loading">Загружаем задания…</DataState> : null
}
export function WorkAction({ row, more = 0 }: { row: Tasks['items'][number]; more?: number }) {
  const { profile, zone, open, students } = useWorkspace()
  const child = profile.role === 'student'
  const title = child
    ? row.title
    : more
      ? 'Проверить работы (' + (more + 1) + ')'
      : row.test
        ? 'Проверить тест'
        : 'Проверить работу'
  const desc = child
    ? [
        row.test ? 'Тест' : 'Домашняя работа',
        row.due ? 'до ' + moment(row.due, zone) : 'без срока',
      ].join(', ')
    : [students.find((s) => s.id === row.person)?.name, row.title].filter(Boolean).join(' — ')
  const content = (
    <>
      {row.test ? <Leaves /> : <Folio />}
      <span>
        <b>{title}</b>
        <small>{desc}</small>
      </span>
      <ChevronRight size={17} />
    </>
  )
  if (more > 0)
    return (
      <Link className="v-task" to="/tutor/attention">
        {content}
      </Link>
    )
  if (row.test)
    return (
      <Link className="v-task" to={(child ? '/student/tests' : '/tutor/bank') + '?issue=' + row.id}>
        {content}
      </Link>
    )
  return (
    <button type="button" className="v-task" onClick={() => open('homework', { id: row.id })}>
      {content}
    </button>
  )
}
